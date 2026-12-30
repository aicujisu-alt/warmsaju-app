package kr.warmsaju

import android.view.View
import android.view.ViewGroup
import android.view.inspector.WindowInspector
import android.widget.EditText
import android.widget.NumberPicker
import android.widget.TimePicker
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.semantics.getOrNull
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.assertIsEnabled
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.assertIsOn
import androidx.compose.ui.test.hasScrollToIndexAction
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performScrollToNode
import androidx.compose.ui.test.performTextInput
import androidx.compose.ui.test.performTextReplacement
import androidx.lifecycle.SavedStateHandle
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.filters.SdkSuppress
import androidx.test.platform.app.InstrumentationRegistry
import java.io.File
import kr.warmsaju.data.PeopleStore
import kr.warmsaju.data.Person
import kr.warmsaju.data.SajuEngine
import kr.warmsaju.ui.InputScreen
import kr.warmsaju.ui.SajuTheme
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
@SdkSuppress(minSdkVersion = 29)
class InputTest {
    @get:Rule val rule = createComposeRule()
    private val instrumentation = InstrumentationRegistry.getInstrumentation()
    private val engine = SajuEngine(instrumentation.targetContext.assets)
    private var out: Person? = null
    private var left = false

    private fun show(person: Person? = samples[0], engine: SajuEngine = this.engine) =
        rule.setContent { SajuTheme { InputScreen("a", person, engine, emptyList(), { left = true }) { out = it } } }

    @Test fun 이혼과_사별을_나누어_묻는다() {
        show()
        rule.onNode(hasScrollToIndexAction()).performScrollToNode(hasText("이혼"))
        rule.onNodeWithText("이혼").assertIsDisplayed()
        rule.onNodeWithText("사별").assertIsDisplayed()
        rule.onNodeWithText("이혼·사별").assertDoesNotExist()
    }

    @Test fun 전에_이혼_사별로_저장한_사람은_다시_고를_때까지_그대로다() {
        show(samples[0].copy(marital = "이혼·사별"))
        rule.onNode(hasScrollToIndexAction()).performScrollToNode(hasText("이혼·사별"))
        rule.onNodeWithText("이혼·사별").assertIsOn()
        rule.onNodeWithText("사별").performClick()
        rule.onNodeWithText("저장").performClick()
        rule.runOnIdle { assertEquals("사별", out?.marital) }
    }

    @Test fun 음력으로만_바꿔도_나가기_전에_묻는다() {
        show()
        rule.onNodeWithText("음력").performClick()
        rule.onNodeWithText("취소").performClick()
        rule.onNodeWithText("저장하지 않고 나갈까요?").assertIsDisplayed()
        assertTrue(!left)
        rule.onNodeWithText("계속 쓰기").performClick()
        rule.onNodeWithText("양력").performClick()
        rule.onNodeWithText("취소").performClick()
        rule.runOnIdle { assertTrue(left) }
    }

    @Test fun 자판으로_넣은_분을_바로_눌러도_잃지_않는다() {
        show()
        rule.onNodeWithText("오전 9:30").performScrollTo().performClick()
        rule.onNodeWithText("이 시각으로").assertIsDisplayed()
        rule.runOnUiThread {
            // 분 칸을 누르고 숫자만 넣은 상태. 자판의 '완료'는 누르지 않았다.
            val pickers = WindowInspector.getGlobalWindowViews().flatMap { it.all() }.filterIsInstance<NumberPicker>()
            val minute = pickers.single { it.maxValue == 59 }.all().filterIsInstance<EditText>().single()
            minute.requestFocus()
            minute.setText("47")
        }
        rule.onNodeWithText("이 시각으로").performClick()
        rule.onNodeWithText("저장").performClick()
        rule.waitUntil(5000) { out != null }
        assertEquals(9 to 47, out!!.hour to out!!.minute)
    }

    private fun openEmptyTime() {
        show(null)
        rule.onNode(SemanticsMatcher("태어난 시각 고르기") { it.config.getOrNull(SemanticsActions.OnClick)?.label == "태어난 시각 고르기" }).performScrollTo().performClick()
        rule.onNodeWithText("이 시각으로").assertIsDisplayed()
    }

    private fun pickers() = WindowInspector.getGlobalWindowViews().flatMap { it.all() }

    @Test fun 시각을_고르기_전에는_정오로_들어가지_않는다() {
        openEmptyTime()
        rule.onNodeWithText("이 시각으로").assertIsNotEnabled()
        // 정말 낮 12시에 태어난 사람은 따로 고른다.
        rule.onNodeWithText("낮 12시가 맞아요").performScrollTo().performClick()
        rule.onNodeWithText("낮 12:00").assertExists()
    }

    @Test fun 한_번이라도_돌리면_고른_시각으로_들어간다() {
        openEmptyTime()
        rule.runOnUiThread { pickers().filterIsInstance<TimePicker>().single().hour = 21 }
        rule.onNodeWithText("낮 12시가 맞아요").assertDoesNotExist()
        rule.onNodeWithText("이 시각으로").assertIsEnabled().performClick()
        rule.onNodeWithText("오후 9:00").assertExists()
    }

    @Test fun 비어_있던_시각에_자판으로_분만_넣어도_고른_것으로_친다() {
        openEmptyTime()
        rule.runOnUiThread {
            val minute = pickers().filterIsInstance<NumberPicker>().single { it.maxValue == 59 }.all().filterIsInstance<EditText>().single()
            minute.requestFocus()
            minute.setText("47")
        }
        rule.onNodeWithText("이 시각으로").assertIsEnabled().performClick()
        rule.onNodeWithText("오후 12:47").assertExists()
    }

    @Test fun 시간대로_고르면_가운데_시각이_들어간다() {
        show()
        rule.onNodeWithText("오전 9:30").performScrollTo().performClick()
        rule.onNodeWithText("두 시간 단위로 고르기 (자시, 축시…)").performScrollTo().performClick()
        // 고르기 전에는 확인을 누를 수 없다. 정오로 들어가면 안 된다.
        rule.onNodeWithText("이 시각으로").assertIsNotEnabled()
        rule.onNodeWithText("미시 · 오후 1:30~오후 3:30").performScrollTo().performClick()
        rule.onNodeWithText("이 시각으로").performClick()
        rule.onNodeWithText("미시 (오후 2:30)").assertExists()
        rule.onNodeWithText("저장").performClick()
        rule.waitUntil(5000) { out != null }
        assertEquals(14 to 30, out!!.hour to out!!.minute)
    }

    @Test fun 서머타임_날에는_그날_시계로_보이고_날짜를_바꿔도_고른_시를_지킨다() {
        show(samples[0].copy(year = 1988, month = 7, day = 15, longitude = null, place = null))
        rule.onNodeWithText("오전 9:30").performScrollTo().performClick()
        rule.onNodeWithText("두 시간 단위로 고르기 (자시, 축시…)").performScrollTo().performClick()
        rule.waitUntil(5000) { rule.onAllNodes(hasText("미시 · 오후 2:30~오후 4:30")).fetchSemanticsNodes().isNotEmpty() }
        rule.onNodeWithText("미시 · 오후 2:30~오후 4:30").performScrollTo().performClick()
        rule.onNodeWithText("이 시각으로").performClick()
        rule.onNodeWithText("미시 (오후 3:30)").assertExists()
        rule.onNodeWithContentDescription("생년월일 여덟 자리").performTextReplacement("19900715")
        rule.waitUntil(5000) { rule.onAllNodes(hasText("미시 (오후 2:30)")).fetchSemanticsNodes().isNotEmpty() }
        rule.onNodeWithText("저장").performClick()
        rule.waitUntil(5000) { out != null }
        assertEquals(14 to 30, out!!.hour to out!!.minute)
    }

    @Test fun 여섯_자리로_적고_떠나면_바로_알린다() {
        show(null)
        rule.onNodeWithContentDescription("생년월일 여덟 자리").performTextInput("580312")
        rule.onNodeWithContentDescription("성명").performClick()
        rule.onNodeWithText("태어난 해를 네 자리로 적어 주세요. 예: 1958년 3월 12일은 19580312").assertExists()
    }

    @Test fun 엔진이_켜지지_않으면_음력_칸에서_알린다() {
        // 검사용 앱의 자산에는 엔진 파일이 없다.
        show(null, SajuEngine(instrumentation.context.assets))
        rule.onNodeWithText("음력").performClick()
        rule.onNodeWithContentDescription("생년월일 여덟 자리").performTextInput("19870612")
        rule.waitUntil(5000) { rule.onAllNodes(hasText("음력 날짜를 확인하지 못했어요. 앱을 닫았다가 다시 열어 주세요.")).fetchSemanticsNodes().isNotEmpty() }
    }

    @Test fun 저장하지_못하면_알리고_같은_화면은_한_번만_연다() {
        // 사용자의 목록을 건드리지 않게 임시 폴더에 저장한다.
        val app = instrumentation.targetContext.applicationContext as App
        val dir = File(app.cacheDir, "test-store").apply { deleteRecursively(); mkdirs() }
        val vm = AppViewModel(app, SavedStateHandle(), PeopleStore(File(dir, "people.json")))
        rule.waitUntil(5000) { vm.people.value != null }
        // 새 파일이 놓일 자리를 폴더로 막아 쓰기를 실패시킨다.
        val block = File(dir, "people.json.new")
        assertTrue(block.mkdir())
        try {
            rule.runOnUiThread { vm.add(); vm.add() }
            assertEquals(2, vm.currentStack.size)
            rule.runOnUiThread { vm.save(samples[0].copy(id = (vm.currentStack.last() as Screen.Input).id)) }
            rule.waitUntil(5000) { vm.saveFailed.value }
            assertEquals("홍길동", vm.people.value!!.first().name)
        } finally {
            dir.deleteRecursively()
        }
    }
}

private fun View.all(): List<View> = listOf(this) + ((this as? ViewGroup)?.let { g -> (0 until g.childCount).flatMap { g.getChildAt(it).all() } }.orEmpty())
