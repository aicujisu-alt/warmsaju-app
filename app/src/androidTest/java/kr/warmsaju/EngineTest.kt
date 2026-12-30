package kr.warmsaju

import android.util.Log
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import java.security.MessageDigest
import java.time.LocalDate
import kotlinx.coroutines.runBlocking
import kr.warmsaju.data.Person
import kr.warmsaju.data.SajuEngine
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class EngineTest {
    private val context = InstrumentationRegistry.getInstrumentation()
    private val engine = SajuEngine(context.targetContext.assets)

    @Test fun 가상_인물_천_명의_풀이가_원본과_같다() = runBlocking {
        val rows = context.context.assets.open("golden.tsv").bufferedReader().readLines()
        assertEquals(1000, rows.size)
        engine.warmUp()
        val times = mutableListOf<Long>()
        val wrong = rows.filter { row ->
            val (now, hash, input) = row.split("\t")
            val t = System.nanoTime()
            val json = engine.reportJson(input, now.toLong())
            times += (System.nanoTime() - t) / 1_000_000
            hash != MessageDigest.getInstance("SHA-256").digest(json.toByteArray()).joinToString("") { "%02x".format(it) }
        }
        Log.i("EngineTest", "중간값 ${times.sorted()[500]}ms, 가장 느린 ${times.max()}ms")
        assertEquals(emptyList<String>(), wrong.map { it.substringAfterLast("\t") })
    }

    @Test fun 풀이를_앱의_꼴로_읽는다() = runBlocking {
        val base = Person(id = "a", name = "홍길동", gender = "남", year = 1990, month = 5, day = 5, hour = 9, minute = 30, longitude = 126.98)
        val now = 1798513200000L // 2026-12-29 12:00 한국
        for (p in listOf(base, base.copy(hour = null, minute = null), base.copy(year = 2019), base.copy(year = 1948, work = "직장인"), base.copy(year = 1987, month = 6, lunar = true, leap = true)))
            assertEquals(8, engine.report(p, now).parts.size)
        val hidden = engine.report(base, now, hideName = true)
        assertTrue(!hidden.toString().contains("홍길동"))
        assertEquals(6, engine.lunarYear(1987).leapMonth)
        assertEquals("SolarDate(year=1987, month=8, day=6)", engine.toSolar(1987, 6, 12, true).toString())
        val t = System.nanoTime()
        assertEquals("BirthHour(name=미시, from=870, to=990, at=930)", engine.hours(LocalDate.of(1988, 7, 15), null).single { it.name == "미시" }.toString())
        Log.i("EngineTest", "열두 시 ${(System.nanoTime() - t) / 1_000_000}ms")
        assertEquals("BirthHour(name=미시, from=810, to=930, at=870)", engine.hours(LocalDate.of(1990, 7, 15), 126.98).single { it.name == "미시" }.toString())
    }
}
