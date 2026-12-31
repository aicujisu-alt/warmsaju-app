package kr.warmsaju

import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.semantics.SemanticsNode
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.semantics.getOrNull
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.hasScrollToIndexAction
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.isRoot
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performScrollToIndex
import androidx.compose.ui.test.performSemanticsAction
import androidx.lifecycle.SavedStateHandle
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import java.io.File
import java.time.LocalDate
import kotlinx.coroutines.runBlocking
import kr.warmsaju.data.Kept
import kr.warmsaju.data.PeopleStore
import kr.warmsaju.data.Person
import kr.warmsaju.data.SajuEngine
import kr.warmsaju.data.Topic
import kr.warmsaju.ui.HomeScreen
import kr.warmsaju.ui.ReadingScreen
import kr.warmsaju.ui.SajuTheme
import kr.warmsaju.ui.SummaryScreen
import kr.warmsaju.ui.YearScreen
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class YearScreenTest {
    @get:Rule val rule = createComposeRule()
    private val instrumentation = InstrumentationRegistry.getInstrumentation()
    private val engine = SajuEngine(instrumentation.targetContext.assets)

    private fun SemanticsNode.collect(into: MutableSet<String>) {
        config.getOrNull(SemanticsProperties.Text)?.forEach { into += it.text.replace('\u00A0', ' ') }
        config.getOrNull(SemanticsProperties.ContentDescription)?.forEach { into += it }
        children.forEach { it.collect(into) }
    }

    private fun everything(): String {
        val seen = mutableSetOf<String>()
        var at = 0
        while (true) {
            try { rule.onNode(hasScrollToIndexAction()).performScrollToIndex(at++) } catch (_: IllegalArgumentException) { break }
            rule.onAllNodes(isRoot(), useUnmergedTree = true).fetchSemanticsNodes().forEach { it.collect(seen) }
        }
        return seen.joinToString("\n")
    }

    private fun oneYear(p: Person, now: Long, kept: List<Kept> = emptyList()): String {
        val r = runBlocking { engine.report(p, now) }
        rule.setContent { SajuTheme { YearScreen(p.name, r, kept, {}) } }
        val all = everything()
        val y = r.year
        val want = listOf("${y.year}년", y.note, y.todo, y.verdict, y.care, y.lead, y.`when`, y.honest) + y.story + y.months.flatMap { listOf(it.range, it.say, it.verdict) }
        assertEquals(emptyList<String>(), want.filter { it !in all })
        assertEquals(12, y.months.size)
        return all
    }

    @Test fun 새해_화면에_할_일과_판정과_좋은_때와_열두_달이_모두_나온다() { assertTrue("우연" in oneYear(samples[0], NOW)) }
    @Test fun 시각을_모르는_사람의_새해_화면도_열린다() { oneYear(samples[1], NOW) }
    @Test fun 아이의_새해_화면은_새로_시작하기_좋은_때를_말한다() { assertTrue("결정하기" !in oneYear(samples[3], NOW)) }

    @Test fun 지난_해에_본_글만_아래에_보인다() {
        val old = Kept(2026, "2026-01-02", "조심", "2026년은 조심할 해예요.", "계약서는 가족에게도 보여 주세요.", "3월 6일~4월 4일")
        val all = oneYear(samples[0], NOW, listOf(old, old.copy(year = 2027, todo = "아직 오지 않은 해의 글")))
        for (t in listOf("2026년에는 이렇게 말했어요", old.line, "할 일 · ${old.todo}", "좋은 때 · ${old.`when`}")) assertTrue(t, t in all)
        assertTrue("2026년 1월 2일에 본 글이에요" in all)
        assertTrue("아직 오지 않은 해의 글" !in all)
    }

    @Test fun 요약_맨_위의_단추로_새해와_주제를_연다() {
        val r = runBlocking { engine.report(samples[0], NOW) }
        var years = 0
        val topics = mutableListOf<Topic>()
        rule.setContent { SajuTheme { SummaryScreen(samples[0], ReportState.Ready("a", r), {}, {}, {}, {}, { _, _ -> }, {}, { r }, { years++ }, { topics += it }) } }
        for (t in listOf("2027년", "돈", "일", "사람", "건강")) { rule.onNodeWithText(t).assertIsDisplayed(); rule.onNodeWithText(t).performSemanticsAction(SemanticsActions.OnClick) }
        assertEquals(1, years)
        assertEquals(r.topics, topics)
    }

    @Test fun 돈_단추는_재물_장에서_펼친다() {
        val r = runBlocking { engine.report(samples[0], NOW) }
        val t = r.topics.single { it.k == "돈" }
        rule.setContent { SajuTheme { ReadingScreen("홍길동", r, t.part, {}, t.section) {} } }
        rule.onNodeWithText(r.parts[t.part].sections[t.section].title).assertIsDisplayed()
        rule.onNode(hasText(r.parts[t.part].sections[0].title)).assertDoesNotExist()
    }

    @Test fun 홈_카드는_이달_한_줄을_판정_없이_그달까지만_보인다() {
        val people = listOf(samples[0].copy(alias = "이슬과 빗물", monthSay = "내 속도대로 가면 돼요", monthUntil = "2027-01-04"), samples[1].copy(alias = "큰 산", monthSay = "지난달 글", monthUntil = "2026-12-06"))
        rule.setContent { SajuTheme { HomeScreen(people, false, {}, {}, {}, {}, {}, {}, {}, LocalDate.parse("2026-12-31")) } }
        val all = everything()
        assertTrue("이달 · 내 속도대로 가면 돼요" in all && "이슬과 빗물 · 1990년 5월 5일" in all)
        assertTrue("지난달 글" !in all)
        for (v in listOf("순조", "무난", "살핌", "조심")) assertTrue(v, v !in all)
    }

    /** 사용자의 목록을 건드리지 않게 임시 폴더에 저장한다. */
    private fun model(vararg people: Person, use: (AppViewModel, PeopleStore) -> Unit) {
        val app = instrumentation.targetContext.applicationContext as App
        val dir = File(app.cacheDir, "test-year").apply { deleteRecursively(); mkdirs() }
        try {
            val store = PeopleStore(File(dir, "people.json"))
            store.save(people.toList())
            val vm = AppViewModel(app, SavedStateHandle(), store)
            rule.waitUntil(5000) { vm.people.value != null }
            use(vm, store)
        } finally {
            dir.deleteRecursively()
        }
    }

    @Test fun 계산하는_동안_고친_사람에게_앞_정보의_글이_붙지_않는다() = model(samples[0]) { vm, _ ->
        val edited = samples[0].copy(year = 1971, month = 11, day = 23)
        rule.runOnUiThread { vm.load("a"); vm.save(edited) }
        rule.waitUntil(20_000) { vm.person("a")!!.engine == vm.engine.version }
        Thread.sleep(1500) // 앞 계산이 늦게 끝나도 바뀌지 않아야 한다.
        val card = vm.person("a")!!
        val r = runBlocking { engine.report(edited, System.currentTimeMillis()) }
        assertEquals(listOf(r.alias, r.month.say, r.month.until), listOf(card.alias, card.monthSay, card.monthUntil))
        assertTrue(card.kept.none { it.todo != r.year.todo })
    }

    @Test fun 달이_지난_카드는_새로_만들고_풀이를_열면_그해의_글을_남긴다() = model(samples[0].copy(alias = "옛 별명", engine = engine.version, monthSay = "지난달 글", monthUntil = "2020-01-01")) { vm, store ->
        rule.waitUntil(20_000) { vm.person("a")!!.monthUntil >= LocalDate.now(KOREA).toString() }
        assertTrue(vm.person("a")!!.kept.isEmpty())
        rule.runOnUiThread { vm.load("a") }
        rule.waitUntil(20_000) { vm.report.value is ReportState.Ready }
        val r = (vm.report.value as ReportState.Ready).report
        assertEquals(listOf(r.year.year to r.year.todo), vm.person("a")!!.kept.map { it.year to it.todo })
        rule.waitUntil(5000) { store.load().people.single().kept.isNotEmpty() }
        assertEquals(vm.people.value, store.load().people)
    }
}
