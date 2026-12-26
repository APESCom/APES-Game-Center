package com.apesone.mobile

import android.app.DownloadManager
import android.content.Context
import android.net.Uri
import android.util.Log

/**
 * Owns cleanup of APES installer downloads started by this application.
 * It deliberately matches the exact official APK URL and never deletes
 * unrelated downloads or APKs downloaded by another application.
 */
internal object ApesInstallerDownloads {
    const val APK_DOWNLOAD_URL =
        "https://github.com/APESCom/APES-Game-Center/releases/download/android-latest/APES-ONE-Android.apk"

    private const val TAG = "APES_INSTALL_CLEANUP"

    fun removePreviousDownloads(context: Context): Int {
        val manager = context.getSystemService(Context.DOWNLOAD_SERVICE) as? DownloadManager
            ?: return 0
        val cursor = try {
            manager.query(DownloadManager.Query())
        } catch (error: Exception) {
            Log.w(TAG, "Could not query APES installer downloads", error)
            return 0
        } ?: return 0

        val downloadIds = mutableListOf<Long>()
        cursor.use { rows ->
            val idColumn = rows.getColumnIndex(DownloadManager.COLUMN_ID)
            val uriColumn = rows.getColumnIndex(DownloadManager.COLUMN_URI)
            if (idColumn < 0 || uriColumn < 0) return@use

            while (rows.moveToNext()) {
                val sourceUrl = rows.getString(uriColumn)
                if (sourceUrl == APK_DOWNLOAD_URL) {
                    downloadIds += rows.getLong(idColumn)
                }
            }
        }

        var removedCount = 0
        downloadIds.forEach { id ->
            try {
                removedCount += manager.remove(id)
            } catch (error: Exception) {
                // A download owned by another application cannot be removed
                // by APES. Leave it alone and continue with our own records.
                Log.w(TAG, "Could not remove APES installer download id=$id", error)
            }
        }
        if (removedCount > 0) {
            Log.i(TAG, "Removed $removedCount previous APES installer download(s)")
        }
        return removedCount
    }
}
