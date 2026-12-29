package kr.warmsaju

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.semantics.getOrNull
import androidx.compose.ui.test.hasScrollToIndexAction
import androidx.compose.ui.test.hasStateDescription
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onFirst
import androidx.compose.ui.test.performScrollToIndex
import androidx.compose.ui.test.performSemanticsAction
import androidx.compose.ui.test.isRoot
import androidx.compose.ui.semantics.SemanticsNode
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import kotlinx.coroutines.runBlocking
import kr.warmsaju.data.Report
import kr.warmsaju.data.SajuEngine
import kr.warmsaju.data.plain
import kr.warmsaju.ui.ReadingScreen
import kr.warmsaju.ui.SajuTheme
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
}
