//! One client's WebSocket: an outgoing queue with its own sender, so a slow client stalls nobody; pings; a close that
//! carries its code even when the client is slow, and drops the connection when it doesn't take that either.

use axum::extract::ws::{CloseFrame, Message, WebSocket};
use axum::body::Bytes;
use futures_util::{stream::SplitSink, stream::SplitStream, SinkExt, StreamExt};
use std::collections::VecDeque;
use std::future::pending;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};
use tokio::sync::{Notify, watch};
use tokio::time::{interval, sleep_until, timeout};

const PING: Duration = Duration::from_secs(20);
const PONG: Duration = Duration::from_secs(10);
/// How long a slow client gets to take the close, and then to answer it.
const CLOSING: Duration = Duration::from_secs(2);

/// What may wait for a client: none for the plain sockets, the rooms' limits.
#[derive(Clone, Copy)]
pub struct Bounds {
    pub backlog: usize,
    pub lossy: usize,
    pub send: Duration,
}

impl Bounds {
    pub const NONE: Bounds = Bounds { backlog: usize::MAX, lossy: usize::MAX, send: Duration::from_secs(60) };
}

#[derive(Default)]
struct Queue {
    seq: u64,
    /// Never dropped.
    main: VecDeque<(u64, Message)>,
    backlog: usize,
    /// Oldest dropped first beyond `Bounds::lossy`.
    lossy: VecDeque<(u64, Message)>,
    lossy_bytes: usize,
}

pub struct Out {
    queue: Mutex<Queue>,
    bounds: Bounds,
    wake: Notify,
    closed: AtomicBool,
    closing: Mutex<Option<(u16, String)>>,
    close: Notify,
    /// Milliseconds since `start` when anything last arrived.
    heard: AtomicU64,
    start: Instant,
}

fn size(message: &Message) -> usize {
    match message {
        Message::Text(text) => text.len(),
        Message::Binary(data) => data.len(),
        _ => 0,
    }
}

impl Out {
    pub fn new(bounds: Bounds) -> Arc<Self> {
        Arc::new(Out {
            queue: Mutex::default(),
            bounds,
            wake: Notify::new(),
            closed: AtomicBool::new(false),
            closing: Mutex::new(None),
            close: Notify::new(),
            heard: AtomicU64::new(0),
            start: Instant::now(),
        })
    }

    pub fn closed(&self) -> bool {
        self.closed.load(Ordering::SeqCst)
    }

    pub fn json(&self, value: serde_json::Value) {
        self.push(Message::Text(value.to_string().into()));
    }

    /// Queues `message`; closes the socket when more than the backlog waits.
    pub fn push(&self, message: Message) {
        if self.closed() {
            return;
        }
        let over = {
            let mut queue = self.queue.lock().unwrap();
            queue.seq += 1;
            queue.backlog += size(&message);
            let seq = queue.seq;
            queue.main.push_back((seq, message));
            queue.backlog > self.bounds.backlog
        };
        if over {
            self.shut(1013, "too slow");
        }
        self.wake.notify_one();
    }

    /// Queues audio that may be dropped, oldest first.
    pub fn push_lossy(&self, data: Bytes) {
        if self.closed() {
            return;
        }
        let mut queue = self.queue.lock().unwrap();
        queue.seq += 1;
        queue.lossy_bytes += data.len();
        let seq = queue.seq;
        queue.lossy.push_back((seq, Message::Binary(data)));
        while queue.lossy_bytes > self.bounds.lossy && queue.lossy.len() > 1 {
            if let Some((_, old)) = queue.lossy.pop_front() {
                queue.lossy_bytes -= size(&old);
            }
        }
        drop(queue);
        self.wake.notify_one();
    }

    /// Closes the socket with `code`. The first call counts.
    pub fn shut(&self, code: u16, reason: &str) {
        if !self.closed.swap(true, Ordering::SeqCst) {
            *self.closing.lock().unwrap() = Some((code, reason.to_string()));
            self.close.notify_one();
        }
    }

    pub fn backlog(&self) -> usize {
        self.queue.lock().unwrap().backlog
    }

    fn next(&self) -> Option<Message> {
        let mut queue = self.queue.lock().unwrap();
        let lossy = match (queue.lossy.front(), queue.main.front()) {
            (Some((human, _)), Some((main, _))) => human < main,
            (first, _) => first.is_some(),
        };
        if lossy {
            let (_, message) = queue.lossy.pop_front()?;
            queue.lossy_bytes -= size(&message);
            Some(message)
        } else {
            let (_, message) = queue.main.pop_front()?;
            queue.backlog -= size(&message);
            Some(message)
        }
    }

    async fn pump(&self, mut sink: SplitSink<WebSocket, Message>) {
        let mut beat = interval(PONG / 2);
        let mut pinged = Duration::ZERO;
        loop {
            let message = match self.next() {
                Some(message) => Some(message),
                None => tokio::select! {
                    biased;
                    _ = self.close.notified() => return self.finish(sink).await,
                    _ = self.wake.notified() => None,
                    _ = beat.tick() => {
                        let now = self.start.elapsed();
                        let heard = Duration::from_millis(self.heard.load(Ordering::Relaxed));
                        if now.saturating_sub(heard) > PING + PONG {
                            self.closed.store(true, Ordering::SeqCst);
                            return; // no answer: the connection is gone
                        }
                        if now.saturating_sub(heard.max(pinged)) >= PING {
                            pinged = now;
                            Some(Message::Ping(Bytes::new()))
                        } else {
                            None
                        }
                    }
                },
            };
            let Some(message) = message else { continue };
            tokio::select! {
                biased;
                _ = self.close.notified() => return self.finish(sink).await,
                sent = timeout(self.bounds.send, sink.send(message)) => match sent {
                    Ok(Ok(())) => {}
                    Ok(Err(_)) => return self.closed.store(true, Ordering::SeqCst),
                    Err(_) => self.shut(1013, "too slow"),
                },
            }
        }
    }

    async fn finish(&self, mut sink: SplitSink<WebSocket, Message>) {
        let closing = self.closing.lock().unwrap().take();
        if let Some((code, reason)) = closing {
            // What was said before the close still goes out, unless the client is too slow for it.
            if code != 1013 && code != 1000 {
                let rest = async {
                    while let Some(message) = self.next() {
                        if sink.send(message).await.is_err() {
                            break;
                        }
                    }
                };
                let _ = timeout(CLOSING, rest).await;
            }
            let frame = Message::Close(Some(CloseFrame { code, reason: reason.into() }));
            let _ = timeout(CLOSING, sink.send(frame)).await;
        }
        // Also sends the answer to a client's close.
        let _ = timeout(CLOSING, sink.close()).await;
    }
}

/// The client's messages; ends when it closes, or shortly after the server does.
pub struct In {
    stream: SplitStream<WebSocket>,
    out: Arc<Out>,
    done: watch::Receiver<bool>,
    sender: tokio::task::JoinHandle<()>,
    /// Closed from here: until when the client may answer the close.
    until: Option<Instant>,
}

/// Runs `socket` with `out` as its sender.
pub fn run(socket: WebSocket, out: Arc<Out>) -> In {
    let (sink, stream) = socket.split();
    let (finished, done) = watch::channel(false);
    let pump = out.clone();
    let sender = tokio::spawn(async move {
        pump.pump(sink).await;
        let _ = finished.send(true);
    });
    In { stream, out, done, sender, until: None }
}

impl In {
    /// The next text or binary message; `None` once the socket is over. May be dropped and called again at any point.
    pub async fn next(&mut self) -> Option<Message> {
        loop {
            let (mut done, until) = (self.done.clone(), self.until);
            let ended = async {
                match until {
                    Some(until) => sleep_until(until.into()).await,
                    None if done.wait_for(|done| *done).await.is_err() => pending().await,
                    None => {}
                }
            };
            let message = tokio::select! {
                message = self.stream.next() => message,
                _ = ended => {
                    if self.until.is_none() {
                        self.until = Some(Instant::now() + CLOSING);
                        continue;
                    }
                    None
                }
            };
            self.out.heard.store(self.out.start.elapsed().as_millis() as u64, Ordering::Relaxed);
            match message {
                Some(Ok(message @ (Message::Text(_) | Message::Binary(_)))) if !self.out.closed() => return Some(message),
                Some(Ok(Message::Close(_))) => {
                    self.out.shut(1000, "");
                    self.end().await;
                    return None;
                }
                Some(Err(_)) | None => {
                    self.end().await;
                    return None;
                }
                Some(Ok(_)) => {}
            }
        }
    }

    /// Lets a close under way go out, then stops the sender.
    async fn end(&mut self) {
        if self.out.closed() {
            let _ = timeout(CLOSING, &mut self.sender).await;
        }
        self.out.closed.store(true, Ordering::SeqCst);
        self.sender.abort();
    }
}

impl Drop for In {
    fn drop(&mut self) {
        self.sender.abort();
    }
}
