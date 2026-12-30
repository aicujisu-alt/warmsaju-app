package kr.warmsaju.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import kr.warmsaju.BuildConfig

@Composable
fun AboutScreen(engineVersion: String, onBack: () -> Unit) {
    val context = LocalContext.current
    val licenses = remember { context.assets.open("licenses.txt").bufferedReader().readText().trim() }
    OneScreen(title = "앱 정보", onBack = onBack, header = { Text("앱 정보", Modifier.semantics { heading() }, style = Type.hero, color = palette.title) }) {
        item { Info("따뜻한 사주", "버전 ${BuildConfig.VERSION_NAME} · 풀이 엔진 ${engineVersion.replace("+수정", " (저장소에 남기지 않은 변경 포함)").replace("-", " · ")}") }
        item { Info("만든 사람", "박지수") }
        item { Info("풀이의 한계", "사주는 오래된 해석 방식이고, 과학으로 확인된 예측은 아니에요. 건강·법률·돈 문제는 전문가와 먼저 상의해 주세요. 옛 책마다 해석이 갈리는 곳은 해당 글에 적어 두었어요.") }
        item { Info("계산 방법", "태어난 시각에서 서머타임을 빼고, 태어난 곳의 경도로 시각을 고친 뒤 여덟 글자를 구해요. 해와 달은 절기가 드는 시각에 바뀌고, 밤 11시부터는 다음 날로 봐요. 해시계와 보통 시계가 철마다 어긋나는 만큼(균시차, 최대 16분쯤)은 넣지 않았어요. 사람마다 쓴 값은 사주 요약의 '자세히 보기'에 있어요.") }
        item { Info("개인정보", "이 앱은 인터넷을 쓰지 않아요. 이름과 생년월일은 이 휴대폰에만 저장되고, 클라우드 백업과 기기 이전에서도 빠져요. 그래서 휴대폰을 바꾸거나 앱을 지우면 목록이 사라져요.") }
        item {
            var open by rememberSaveable { mutableStateOf(false) }
            Info("오픈소스 라이선스", licenses) {
                if (open) Text(remember { context.assets.open("licenses_full.txt").bufferedReader().readText().trim() }, style = Type.small, color = palette.sub)
                ExpandRow(if (open) "접기" else "전문 보기", open) { open = !open }
            }
        }
    }
}

@Composable
private fun Info(title: String, text: String, more: @Composable () -> Unit = {}) = CardBox {
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(title, Modifier.semantics { heading() }, style = Type.strong, color = palette.title)
        Text(text, Modifier.padding(bottom = 2.dp), style = Type.item, color = palette.body)
        more()
    }
}
