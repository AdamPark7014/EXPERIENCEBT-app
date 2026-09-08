package mx.experiencebt.mobile.core.offline

import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

/** Estado que la interfaz muestra siempre en puerta y taquilla. */
enum class SyncState { ONLINE, OFFLINE, SYNCING, SYNCED }

data class SyncStatus(
    val state: SyncState = SyncState.ONLINE,
    val pending: Int = 0,
    val lastSyncAt: Long? = null,
    val lastError: String? = null,
)

object SyncStatusBus {
    private val _status = MutableStateFlow(SyncStatus())
    val status: StateFlow<SyncStatus> = _status.asStateFlow()

    fun update(transform: (SyncStatus) -> SyncStatus) {
        _status.value = transform(_status.value)
    }
}
