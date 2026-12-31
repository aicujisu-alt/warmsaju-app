package kr.warmsaju

import android.graphics.pdf.PdfRenderer
import android.os.ParcelFileDescriptor
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.filters.SdkSuppress
import androidx.test.platform.app.InstrumentationRegistry
import java.io.File
import java.text.Normalizer
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kr.warmsaju.data.Block
import kr.warmsaju.data.Person
import kr.warmsaju.data.Report
import kr.warmsaju.data.SajuEngine
import kr.warmsaju.data.plain
import kr.warmsaju.share.writePdf
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith

/** 풀이 글의 모든 문단. 화면과 PDF가 하나도 빠뜨리지 않는지 볼 때 쓴다. */
fun Report.texts(): List<String> = parts.flatMap { p ->
    listOf(p.title, p.bridge, p.aha.plain()) + p.sections.flatMap { s ->
        listOf(s.name, s.title) + s.blocks.flatMap { b ->
            when (b) {
                is Block.Paragraph -> listOf(b.h, b.s.plain())
                is Block.Cards -> listOf(b.title) + b.items.flatMap { listOf(it.k, it.v) }
                is Block.Decades -> b.items.flatMap { listOf(it.ganzhi, it.verdict, it.basis, it.s.plain()) + it.head.split(" · ") }
                is Block.Years -> listOf(b.title, b.note) + b.items.flatMap { listOf(it.year, it.topic, it.todo, it.`when`, it.watch, it.basis, it.verdict) }
                is Block.Months -> listOf(b.title) + b.items.flatMap { listOf(it.range, it.say, it.ganzhi, it.tenGod, it.stage, it.verdict) }
            }
        }
    }
}.filter { it.isNotEmpty() }

val samples = listOf(
    Person(id = "a", name = "홍길동", gender = "남", year = 1990, month = 5, day = 5, hour = 9, minute = 30, place = "서울특별시 종로구", longitude = 126.98, marital = "기혼", work = "직장인"),
    Person(id = "b", name = "강철수", gender = "남", year = 1948, month = 3, day = 12),
    Person(id = "c", name = "남궁<b>빛나리", gender = "여", lunar = true, leap = true, year = 1987, month = 6, day = 12, hour = 14, minute = 30),
    Person(id = "d", name = "오하늘", gender = "여", year = 2019, month = 2, day = 4, hour = 12, minute = 10),
)
const val NOW = 1798513200000L // 2026-12-29 12:00 한국

@RunWith(AndroidJUnit4::class)
@SdkSuppress(minSdkVersion = 35)
class ShareTest {
    private val context = InstrumentationRegistry.getInstrumentation().targetContext
    private val engine = SajuEngine(context.assets)
    // 辰·辛 같은 글자는 모양이 같은 부수 기호로 뽑히기도 해서, 한 꼴로 맞춘 뒤 글자와 숫자만 견준다.
    private fun squash(s: String) = Normalizer.normalize(s, Normalizer.Form.NFKC).replace('\u2E92', '巳').filter { it.isLetterOrDigit() }

    /**
     * 풀이 데이터에 든 모든 글. 새 항목이 생겨도 PDF에서 빠지면 검사가 실패하게, 항목 이름을 적지 않고 통째로 훑는다.
     * 뺀 것: 화면에도 나오지 않는 값(key, me, cal, 블록 종류, 모르는 태어난 시)과 앱에서 누를 곳을 알리는 문장.
     */
    private fun JsonElement.strings(): List<String> = when (this) {
        is JsonArray -> if (isNotEmpty() && all { it is JsonObject && "t" in it }) listOf(joinToString("") { it.jsonObject.getValue("t").jsonPrimitive.content }) else flatMap { it.strings() }
        is JsonObject -> if (this["unknown"] == JsonPrimitive(true)) emptyList()
            else filter { (k, v) -> k != "key" && k != "me" && k != "cal" && !(k == "k" && v.jsonPrimitive.content in setOf("p", "cards", "decades", "years", "months")) }.values.flatMap { it.strings() }
        is JsonPrimitive -> if (isString) content.replace(Regex(" [^.]*('정보 수정'|다른 쪽 풀이는)[^.]*\\."), "").split(" · ") else emptyList()
    }

    /** 새해 화면(year)과 이달 한 줄(month)은 본문의 글을 앱 화면에 맞게 다시 모은 것이라 PDF에 따로 넣지 않는다. */
    private fun missing(r: Report, text: String) = JsonObject(Json.encodeToJsonElement(Report.serializer(), r).jsonObject - setOf("topics", "year", "month")).strings().filter { squash(it) !in text }

    private fun pdfText(p: Person, hide: Boolean): Pair<Report, String> = runBlocking {
        val r = engine.report(p, NOW, hideName = hide)
        val file = File(context.cacheDir, "test.pdf")
        file.outputStream().use { writePdf(r, p, hide, it) }
        val text = PdfRenderer(ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY)).use { pdf ->
            (0 until pdf.pageCount).joinToString("") { i ->
                // 쪽 아래의 앱 이름과 쪽 번호는 문단 사이에 끼어드니 뺀다.
                pdf.openPage(i).use { page -> page.textContents.joinToString("") { it.text }.let(::squash).replace(squash((if (hide) "" else "${p.name}님 · ") + "따뜻한 사주 · ${r.asOf} 기준") + (i + 1) + pdf.pageCount, "") }
            }
        }
        file.delete()
        r to text
    }

    @Test fun PDF에_풀이가_빠짐없이_들어간다() {
        for (p in samples) {
            val (r, text) = pdfText(p, false)
            assertEquals(p.name, emptyList<String>(), missing(r, text))
            assertTrue(squash(p.name) in text && squash(p.birthText) in text)
        }
    }

    @Test fun 가린_PDF에는_이름과_생년월일이_없다() {
        for (p in samples) {
            val (r, text) = pdfText(p, true)
            // 태어난 시각을 짐작하게 하는 '확인할 점'과 계산 근거는 가린다. 기준일은 위에서 지운 꼬리말에 있다.
            assertEquals(p.name, emptyList<String>(), missing(r.copy(asOf = "", basis = emptyList(), checks = r.checks.filter { it.options.isEmpty() }), text))
            for (secret in listOf(p.name, p.birthText, "${p.year}년${p.month}월", "계산 근거", p.place ?: "계산 근거")) assertFalse("${p.name}: $secret", squash(secret) in text)
        }
    }
}
