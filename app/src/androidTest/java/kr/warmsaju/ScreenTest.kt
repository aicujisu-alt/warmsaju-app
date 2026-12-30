package kr.warmsaju

import android.content.ActivityNotFoundException
import android.content.ContextWrapper
import android.content.Intent
import android.provider.CalendarContract
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.semantics.getOrNull
import androidx.compose.ui.test.DeviceConfigurationOverride
import androidx.compose.ui.test.FontScale
import androidx.compose.ui.test.hasAnyDescendant
import androidx.compose.ui.test.hasScrollToIndexAction
import androidx.compose.ui.test.hasStateDescription
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onFirst
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollToIndex
import androidx.compose.ui.test.performScrollToNode
import androidx.compose.ui.test.performSemanticsAction
import androidx.compose.ui.test.isRoot
import androidx.compose.ui.semantics.SemanticsNode
import androidx.compose.ui.text.TextLayoutResult
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import java.time.Instant
import java.time.ZoneId
import java.time.ZoneOffset
import kotlinx.coroutines.runBlocking
import kr.warmsaju.data.Block
import kr.warmsaju.data.Report
import kr.warmsaju.data.SajuEngine
import kr.warmsaju.data.plain
import kr.warmsaju.ui.ReadingScreen
import kr.warmsaju.ui.SajuTheme
import kr.warmsaju.ui.SummaryScreen
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class ScreenTest {
    @get:Rule val rule = createComposeRule()
    private val engine = SajuEngine(InstrumentationRegistry.getInstrumentation().targetContext.assets)

    private fun SemanticsNode.collect(into: MutableSet<String>) {
        config.getOrNull(SemanticsProperties.Text)?.forEach { into += it.text }
        children.forEach { it.collect(into) }
    }

    /** 부마다 끝까지 넘기고 접힌 해를 모두 펼치면서 화면에 나온 글을 모은다. */
    @Test fun 읽기_화면에_풀이가_빠짐없이_나온다() {
        var report by mutableStateOf<Report?>(null)
        var part by mutableIntStateOf(0)
        rule.setContent { SajuTheme { report?.let { ReadingScreen("홍길동", it, part, {}) {} } } }
        for (p in samples) {
            val r = runBlocking { engine.report(p, NOW) }
            val seen = mutableSetOf<String>()
            report = r
            for (i in r.parts.indices) {
                part = i
                rule.waitForIdle()
                var at = 0
                while (true) {
                    try { rule.onNode(hasScrollToIndexAction()).performScrollToIndex(at++) } catch (_: IllegalArgumentException) { break }
                    // 하단 막대에 가려진 줄도 있어 손가락 위치가 아니라 동작으로 누른다.
                    repeat(rule.onAllNodes(hasStateDescription("접힘")).fetchSemanticsNodes().size) { rule.onAllNodes(hasStateDescription("접힘")).onFirst().performSemanticsAction(SemanticsActions.OnClick) }
                    rule.onAllNodes(isRoot(), useUnmergedTree = true).fetchSemanticsNodes().forEach { it.collect(seen) }
                }
            }
            val all = seen.joinToString("\n")
            // 첫 부의 여는 글은 요약 화면에 있다.
            assertEquals(p.name, emptyList<String>(), (r.texts() - r.parts[0].aha.plain()).filter { it !in all })
        }
    }

    @Test fun 부록의_표시는_이름만_보이고_누르면_펼친다() {
        val r = runBlocking { engine.report(samples[0], NOW) }
        val signs = r.parts.last().sections.single { it.name == "옛 책에 나오는 표시" }.blocks.filterIsInstance<Block.Paragraph>().drop(1)
        rule.setContent { SajuTheme { ReadingScreen("홍길동", r, r.parts.lastIndex, {}) {} } }
        val first = signs.first { it.h.isNotEmpty() }
        rule.onNode(hasScrollToIndexAction()).performScrollToNode(hasText(first.h))
        rule.onNodeWithText(first.s.plain(), useUnmergedTree = true).assertDoesNotExist()
        rule.onNode(hasStateDescription("접힘") and hasText(first.h)).performSemanticsAction(SemanticsActions.OnClick)
        rule.onNodeWithText(first.s.plain(), useUnmergedTree = true).assertExists()
    }

    @Test fun 좋은_때를_달력_앱에_채워_연다() {
        val r = runBlocking { engine.report(samples[0], NOW) }
        val cal = r.cal!!
        var sent: Intent? = null
        var missing = false
        rule.setContent {
            val real = LocalContext.current
            val context = object : ContextWrapper(real) {
                override fun startActivity(intent: Intent) { if (missing) throw ActivityNotFoundException(); sent = intent }
            }
            CompositionLocalProvider(LocalContext provides context) { SajuTheme { SummaryScreen(samples[0], ReportState.Ready("a", r), {}, {}, {}, {}, { _, _ -> }, {}, { r }) } }
        }
        rule.onNode(hasScrollToIndexAction()).performScrollToNode(hasText("달력에 담기"))
        rule.onNodeWithText("달력에 담기").performClick()
        val i = sent!!
        assertEquals(Intent.ACTION_INSERT, i.action)
        assertEquals(CalendarContract.Events.CONTENT_URI, i.data)
        assertEquals(true, i.getBooleanExtra(CalendarContract.EXTRA_EVENT_ALL_DAY, false))
        // 달력 앱이 시각을 한국 시간으로 읽든 세계 표준시로 읽든 같은 날이어야 한다.
        for ((key, day) in listOf(CalendarContract.EXTRA_EVENT_BEGIN_TIME to cal.start, CalendarContract.EXTRA_EVENT_END_TIME to cal.end))
            for (zone in listOf(ZoneOffset.UTC, ZoneId.of("Asia/Seoul"))) assertEquals(day, Instant.ofEpochMilli(i.getLongExtra(key, 0)).atZone(zone).toLocalDate().toString())
        val text = listOf(CalendarContract.Events.TITLE, CalendarContract.Events.DESCRIPTION).joinToString(" ") { i.getStringExtra(it)!! }
        assertEquals("이름은 달력에 적지 않는다", false, samples[0].name in text)
        assertEquals(true, cal.title in text)
        // 달력 앱이 없어도 앱이 멈추지 않는다.
        missing = true
        rule.onNodeWithText("달력에 담기").performClick()
        rule.onNodeWithText("달력 앱을 찾지 못했어요.").assertExists()
    }

    @Test fun 요약에_필요한_기운을_고른_까닭이_보인다() {
        val r = samples.map { runBlocking { engine.report(it, NOW) } }.first { it.needWhy.isNotEmpty() }
        rule.setContent { SajuTheme { SummaryScreen(samples[0], ReportState.Ready("a", r), {}, {}, {}, {}, { _, _ -> }, {}, { r }) } }
        rule.onNode(hasScrollToIndexAction()).performScrollToNode(hasText(r.needWhy))
        rule.onNodeWithText(r.needWhy).assertExists()
    }

    @Test fun 글자를_크게_해도_미리보기가_잘리지_않는다() {
        val r = runBlocking { engine.report(samples[0], NOW) }
        rule.setContent {
            DeviceConfigurationOverride(DeviceConfigurationOverride.FontScale(2f)) {
                SajuTheme { SummaryScreen(samples[0], ReportState.Ready("a", r), {}, {}, {}, {}, { _, _ -> }, {}, { r }) }
            }
        }
        val list = rule.onNode(hasScrollToIndexAction())
        list.performScrollToNode(hasAnyDescendant(hasText(r.parts[0].preview)))
        val cut = r.parts.map { it.preview }.filter { text ->
            val layouts = mutableListOf<TextLayoutResult>()
            rule.onNodeWithText(text, useUnmergedTree = true).fetchSemanticsNode().config[SemanticsActions.GetTextLayoutResult].action!!(layouts)
            layouts.single().let { it.didOverflowHeight || it.multiParagraph.didExceedMaxLines }
        }
        assertEquals(emptyList<String>(), cut)
    }
}
