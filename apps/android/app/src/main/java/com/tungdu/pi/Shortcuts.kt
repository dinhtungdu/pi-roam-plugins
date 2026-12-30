package com.tungdu.pi

import android.content.Context
import android.content.Intent
import android.content.pm.ShortcutInfo
import android.content.pm.ShortcutManager
import android.graphics.drawable.Icon

/** Alfred in the share sheet's first row, with Pi's icon (`shortcuts.xml`'s share target), and on a long press of the app's icon. */
object Shortcuts {
    private const val ALFRED = "com.tungdu.pi.ALFRED"

    fun offerAlfred(context: Context) {
        val alfred = ShortcutInfo.Builder(context, "alfred")
            .setShortLabel("Alfred")
            .setIcon(Icon.createWithResource(context, R.mipmap.ic_launcher))
            .setCategories(setOf(ALFRED))
            .setLongLived(true)
            .setIntent(Intent(Intent.ACTION_SEND).setClass(context, ShareActivity::class.java).setType("text/plain"))
            .build()
        runCatching { context.getSystemService(ShortcutManager::class.java).pushDynamicShortcut(alfred) }
    }
}
