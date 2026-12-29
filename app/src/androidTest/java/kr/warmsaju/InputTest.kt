package kr.warmsaju

import android.view.View
import android.view.ViewGroup
import android.view.inspector.WindowInspector
import android.widget.EditText
import android.widget.NumberPicker
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performTextInput
import androidx.lifecycle.SavedStateHandle
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.filters.SdkSuppress
import androidx.test.platform.app.InstrumentationRegistry
import java.io.File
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

    @Test fun 시간대로_고르면_가운데_시각이_들어간다() {
        show()
        rule.onNodeWithText("오전 9:30").performScrollTo().performClick()
        rule.onNodeWithText("두 시간 단위로 고르기 (자시, 축시…)").performScrollTo().performClick()
        rule.onNodeWithText("미시 · 오후 1:30~오후 3:30").performScrollTo().performClick()
        rule.onNodeWithText("이 시각으로").performClick()
        rule.onNodeWithText("저장").performClick()
        rule.waitUntil(5000) { out != null }
        assertEquals(14 to 30, out!!.hour to out!!.minute)
    }

    @Test fun 엔진이_켜지지_않으면_음력_칸에서_알린다() {
        // 검사용 앱의 자산에는 엔진 파일이 없다.
        show(null, SajuEngine(instrumentation.context.assets))
        rule.onNodeWithText("음력").performClick()
        rule.onNodeWithContentDescription("생년월일 여덟 자리").performTextInput("19870612")
        rule.waitUntil(5000) { rule.onAllNodes(hasText("음력 날짜를 확인하지 못했어요. 앱을 닫았다가 다시 열어 주세요.")).fetchSemanticsNodes().isNotEmpty() }
    }

    @Test fun 저장하지_못하면_알리고_같은_화면은_한_번만_연다() {
        val app = instrumentation.targetContext.applicationContext as App
        val vm = AppViewModel(app, SavedStateHandle())
        rule.waitUntil(5000) { vm.people.value != null }
        // 새 파일이 놓일 자리를 폴더로 막아 쓰기를 실패시킨다. 저장된 목록은 건드리지 않는다.
        val block = File(app.noBackupFilesDir, "people.json.new")
        assertTrue(block.mkdir())
        try {
            rule.runOnUiThread { vm.add(); vm.add() }
            assertEquals(2, vm.currentStack.size)
            rule.runOnUiThread { vm.save(samples[0].copy(id = (vm.currentStack.last() as Screen.Input).id)) }
            rule.waitUntil(5000) { vm.saveFailed.value }
            assertEquals("홍길동", vm.people.value!!.first().name)
        } finally {
            block.delete()
        }
    }
}

private fun View.all(): List<View> = listOf(this) + ((this as? ViewGroup)?.let { g -> (0 until g.childCount).flatMap { g.getChildAt(it).all() } }.orEmpty())
