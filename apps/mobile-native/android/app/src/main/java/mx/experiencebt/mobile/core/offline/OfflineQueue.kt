package mx.experiencebt.mobile.core.offline

import android.content.Context
import com.squareup.moshi.JsonClass
import com.squareup.moshi.Types
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import mx.experiencebt.mobile.core.net.ApiClient
import java.io.File
import java.util.UUID

/**
 * Operacion pendiente de enviar. Solo mutaciones criticas de puerta y taquilla:
 * cada una lleva su `idempotencyKey`, que es lo que hace seguro reintentar.
 */
@JsonClass(generateAdapter = false)
data class QueuedOp(
    val id: String = UUID.randomUUID().toString(),
    /** `scan` | `checkout` | `latency` */
    val kind: String,
    val eventId: String,
    val payloadJson: String,
    val idempotencyKey: String = UUID.randomUUID().toString(),
    val createdAt: Long = System.currentTimeMillis(),
    val attempts: Int = 0,
    val lastAttemptAt: Long? = null,
    val lastError: String? = null,
    /** El servidor contesto que no: espera a que alguien la resuelva, no se reintenta sola. */
    val rejected: Boolean = false,
    /** Que era y de cuanto, para reconocerla en la lista. */
    val label: String? = null,
    val total: Double? = null,
)

/**
 * Cola en un JSON en `filesDir`. Sin Room: son decenas de filas, no miles, y
 * un archivo se inspecciona y se depura sin herramientas.
 */
object OfflineQueue {
    private lateinit var file: File
    private val adapter by lazy {
        val type = Types.newParameterizedType(List::class.java, QueuedOp::class.java)
        ApiClient.moshi.adapter<List<QueuedOp>>(type)
    }
    private val _pending = MutableStateFlow(0)
    val pendingCount: StateFlow<Int> = _pending.asStateFlow()

    fun install(context: Context) {
        file = File(context.applicationContext.filesDir, "ebt_offline_queue.json")
        _pending.value = load().size
    }

    @Synchronized
    fun load(): List<QueuedOp> {
        if (!::file.isInitialized || !file.exists()) return emptyList()
        return runCatching { adapter.fromJson(file.readText()) }.getOrNull().orEmpty()
    }

    @Synchronized
    fun enqueue(op: QueuedOp) = persist(load() + op)

    @Synchronized
    fun upsert(op: QueuedOp) = persist(load().filter { it.id != op.id } + op)

    @Synchronized
    fun remove(ids: Set<String>) = persist(load().filter { it.id !in ids })

    @Synchronized
    fun clear() = persist(emptyList())

    private fun persist(items: List<QueuedOp>) {
        if (!::file.isInitialized) return
        if (items.isEmpty()) file.delete() else file.writeText(adapter.toJson(items))
        _pending.value = items.size
    }
}
