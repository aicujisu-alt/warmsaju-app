package kr.warmsaju.data

import android.content.res.AssetManager
import com.dokar.quickjs.QuickJs
import java.time.LocalDate
import java.util.concurrent.Executors
import kotlinx.coroutines.asCoroutineDispatcher
import kotlinx.coroutines.withContext
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonPrimitive

@Serializable
data class LunarYear(val days: List<Int>, val leapMonth: Int, val leapDays: Int)

@Serializable
data class SolarDate(val year: Int, val month: Int, val day: Int)

/** 그날의 한 시(자시, 축시…). 시각은 그날 시계로 자정부터 센 분이고, at은 가운데다. */
@Serializable
data class BirthHour(val name: String, val from: Int, val to: Int, val at: Int)

/** warmsaju 엔진(assets/engine.js)을 QuickJS로 돌린다. 앱에 하나만 두고, 늘 같은 스레드에서 부른다. */
class SajuEngine(private val assets: AssetManager) {
    // JS 스택이 스레드 스택을 넘으면 앱이 통째로 죽는다. 스레드 쪽을 넉넉히 잡는다.
    private val thread = Executors.newSingleThreadExecutor { Thread(null, it, "saju-engine", 4L * 1024 * 1024) }.asCoroutineDispatcher()
    private val json = Json { ignoreUnknownKeys = false }
    private var js: QuickJs? = null

    val version: String by lazy { assets.open("engine-version.txt").bufferedReader().readText().trim() }

    private suspend fun call(function: String, vararg args: Any): String = withContext(thread) {
        val runtime = js ?: QuickJs.create(thread).also {
            it.maxStackSize = 1024L * 1024
            it.evaluate<Any?>(assets.open("engine.js").bufferedReader().readText())
            js = it
        }
        runtime.evaluate("SajuApp.$function(${args.joinToString(",") { a -> if (a is String) JsonPrimitive(a).toString() else a.toString() }})")
    }

    suspend fun warmUp() { call("lunarYear", 2000) }

    suspend fun reportJson(input: String, nowMs: Long): String = call("report", input, nowMs)

    suspend fun report(person: Person, nowMs: Long, hideName: Boolean = false): Report =
        withContext(thread) { json.decodeFromString(reportJson(person.engineInput(hideName).toString(), nowMs)) }

    suspend fun lunarYear(year: Int): LunarYear = json.decodeFromString(call("lunarYear", year))

    suspend fun toSolar(year: Int, month: Int, day: Int, leap: Boolean): SolarDate =
        json.decodeFromString(call("toSolar", year, month, day, leap))

    /** 그날 그곳의 열두 시. 자정에 걸린 시는 둘로 나뉜다. 곳을 모르면 서울로 본다. */
    suspend fun hours(date: LocalDate, longitude: Double?): List<BirthHour> =
        json.decodeFromString(call("hours", date.year, date.monthValue, date.dayOfMonth, longitude ?: JsonNull))
}
