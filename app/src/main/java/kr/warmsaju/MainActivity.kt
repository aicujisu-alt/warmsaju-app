package kr.warmsaju

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.viewModels
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveableStateHolder
import androidx.lifecycle.compose.LifecycleResumeEffect
import kr.warmsaju.share.cleanShared
import kr.warmsaju.ui.AboutScreen
import kr.warmsaju.ui.HomeScreen
import kr.warmsaju.ui.InputScreen
import kr.warmsaju.ui.Loading
import kr.warmsaju.ui.OneScreen
import kr.warmsaju.ui.ReadingScreen
import kr.warmsaju.ui.SajuTheme
import kr.warmsaju.ui.SummaryScreen

class MainActivity : ComponentActivity() {
    private val vm by viewModels<AppViewModel>()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        cleanShared(this)
        setContent { SajuTheme { Root(vm) } }
    }
}

@Composable
private fun Root(vm: AppViewModel) {
    val people by vm.people.collectAsState()
    val broken by vm.storeBroken.collectAsState()
    val report by vm.report.collectAsState()
    val stack by vm.stack.collectAsState(vm.currentStack)
    val holder = rememberSaveableStateHolder()
    val list = people ?: return // 목록을 읽는 짧은 동안은 바탕만 보인다.
    val screen = stack.last()
    BackHandler(stack.size > 1) { vm.back() }
    // 떠난 화면의 내용은 버린다. 안 그러면 '사주 추가'에 앞 사람 정보가 남아 있다.
    val seen = remember { mutableSetOf<String>() }
    LaunchedEffect(stack) {
        val alive = stack.map(Screen::save).toSet()
        (seen - alive).forEach(holder::removeState)
        seen.clear(); seen += alive
    }

    // 화면마다 스크롤 위치와 쓰던 내용을 따로 지킨다. 돌아오면 보던 자리다.
    holder.SaveableStateProvider(screen.save()) {
        when (screen) {
            Screen.Home -> {
                HomeScreen(list, broken, { vm.open(Screen.Summary(it.id)) }, { vm.open(Screen.Input(null)) }, { vm.open(Screen.Input(it.id)) }, { vm.delete(it.id) }, { vm.open(Screen.About) })
                LaunchedEffect(Unit) { vm.engine.warmUp() }
            }
            Screen.About -> AboutScreen(vm.engine.version, vm::back)
            is Screen.Input -> InputScreen(vm.person(screen.id), vm.engine, vm.places, vm::back, vm::save)
            is Screen.Summary, is Screen.Reading -> {
                val id = if (screen is Screen.Summary) screen.id else (screen as Screen.Reading).id
                val person = list.find { it.id == id } ?: return@SaveableStateProvider
                // 다시 켰을 때 날짜가 바뀌었으면 새 날짜로 만든다.
                LifecycleResumeEffect(person) { vm.load(id); onPauseOrDispose {} }
                // 앞서 본 다른 사람의 풀이가 잠깐 비치지 않게 한다.
                val state = report.takeIf { it.id == id } ?: ReportState.Loading(id)
                val ready = state as? ReportState.Ready
                if (screen is Screen.Reading && ready != null)
                    ReadingScreen(ready.report, screen.part, vm::back) { vm.replace(Screen.Reading(id, it)) }
                else if (screen is Screen.Reading) OneScreen("", vm::back) { item { Loading() } }
                else SummaryScreen(
                    person, state, vm::back, { vm.open(Screen.Reading(id, it)) }, { vm.open(Screen.Input(id)) }, { vm.delete(id) },
                    { key, yes -> vm.answer(id, key, yes) }, { vm.load(id, retry = true) },
                    { hide -> vm.reportForSharing(person, hide) },
                )
            }
        }
    }
}
