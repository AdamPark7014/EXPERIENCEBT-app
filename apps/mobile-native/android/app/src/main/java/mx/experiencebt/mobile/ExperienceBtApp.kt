package mx.experiencebt.mobile

import android.app.Application
import coil.ImageLoader
import coil.ImageLoaderFactory
import coil.disk.DiskCache
import coil.memory.MemoryCache
import mx.experiencebt.mobile.core.offline.NetworkMonitor
import mx.experiencebt.mobile.core.offline.OfflineQueue

class ExperienceBtApp : Application(), ImageLoaderFactory {

    override fun onCreate() {
        super.onCreate()
        NetworkMonitor.install(this)
        OfflineQueue.install(this)
    }

    /** Carteles de evento y logos de cliente: cache generosa, se ven mil veces. */
    override fun newImageLoader(): ImageLoader = ImageLoader.Builder(this)
        .memoryCache { MemoryCache.Builder(this).maxSizePercent(0.2).build() }
        .diskCache {
            DiskCache.Builder()
                .directory(cacheDir.resolve("image_cache"))
                .maxSizeBytes(128L * 1024 * 1024)
                .build()
        }
        .crossfade(true)
        // La foto de un evento cambia de direccion cuando cambia: lo guardado sirve siempre, tambien sin red.
        .respectCacheHeaders(false)
        .build()
}
