package kr.warmsaju.ui

import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import java.time.LocalDate
import kr.warmsaju.KOREA
import kr.warmsaju.data.Person
import kr.warmsaju.data.monthLine

@Composable
fun HomeScreen(people: List<Person>, storeBroken: Boolean, onSendBroken: () -> Unit, onDeleteBroken: () -> Unit, onOpen: (Person) -> Unit, onAdd: () -> Unit, onEdit: (Person) -> Unit, onDelete: (Person) -> Unit, onAbout: () -> Unit, today: LocalDate = LocalDate.now(KOREA)) {
    var deleting by rememberSaveable { mutableStateOf<String?>(null) }
    var dropping by rememberSaveable { mutableStateOf(false) }
    OneScreen(
        title = "따뜻한 사주",
        actions = { OverflowMenu("앱 정보" to onAbout) },
        header = {
            Text("따뜻한 사주", Modifier.semantics { heading() }, style = Type.hero, color = palette.title, textAlign = TextAlign.Center)
            if (people.isNotEmpty()) Text("저장한 사주 ${people.size}개", Modifier.padding(top = 6.dp), style = Type.label, color = palette.sub)
        },
        bottom = { Box(Modifier.fillMaxWidth(), Alignment.Center) { FilledButton(if (people.isEmpty()) "내 사주 보기" else "사주 추가", onClick = onAdd) } },
    ) {
        if (storeBroken) item {
            CardBox {
                Text("저장한 목록을 읽지 못해 새 목록으로 시작했어요. 읽지 못한 파일은 이 휴대폰에 남겨 뒀어요. 이름과 생년월일이 들어 있으니, 필요 없으면 지워 주세요.", style = Type.body, color = palette.error)
                Row(Modifier.padding(top = 12.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) { SoftButton("파일 보내기", onClick = onSendBroken); SoftButton("지우기") { dropping = true } }
            }
        }
        if (people.isEmpty()) item {
            CardBox(padding = PaddingValues(horizontal = 24.dp, vertical = 36.dp)) {
                Text("태어난 날을 넣으면\n사주 여덟 글자와 풀이를 보여 드려요.", Modifier.fillMaxWidth(), style = Type.opening, color = palette.title, textAlign = TextAlign.Center)
                Text("입력한 내용은 이 휴대폰에만 저장돼요.", Modifier.fillMaxWidth().padding(top = 12.dp), style = Type.small, color = palette.sub, textAlign = TextAlign.Center)
            }
        }
        items(people, key = { it.id }) { p ->
            PersonCard(p, p.monthLine(today), { onOpen(p) }, { onEdit(p) }, { deleting = p.id })
        }
    }
    if (dropping) ConfirmDialog("읽지 못한 파일을 지울까요?", "그 안의 이름과 생년월일은 되돌릴 수 없어요.", "삭제", { dropping = false }) { dropping = false; onDeleteBroken() }
    people.find { it.id == deleting }?.let { p -> DeleteDialog(p, { deleting = null }) { deleting = null; onDelete(p) } }
}

@Composable
fun DeleteDialog(person: Person, onDismiss: () -> Unit, onConfirm: () -> Unit) =
    ConfirmDialog("${person.name}님의 사주를 지울까요?", "지나온 해에 답한 내용도 함께 지워지고, 되돌릴 수 없어요.", "삭제", onDismiss, onConfirm = onConfirm)

@Composable
private fun PersonCard(p: Person, month: String, onOpen: () -> Unit, onEdit: () -> Unit, onDelete: () -> Unit) {
    val menu = remember { mutableStateOf(false) }
    CardBox(Modifier.clip(CardShape).combinedClickable(onLongClickLabel = "수정과 삭제", onLongClick = { menu.value = true }, onClick = onOpen), padding = PaddingValues(start = 24.dp, top = 12.dp, end = 8.dp, bottom = 20.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f).padding(top = 8.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text(p.name, style = Type.bar, color = palette.title)
                Text(if (p.alias.isEmpty()) p.birthText else "${p.alias} · ${p.birthText}", style = Type.small, color = palette.sub)
            }
            OverflowMenu("정보 수정" to onEdit, "삭제" to onDelete, label = "${p.name}님 옵션", state = menu)
        }
        // 판정은 적지 않는다. 가족의 카드가 좋고 나쁨으로 견줘 보이지 않게 한다.
        if (month.isNotEmpty()) Text("이달 · $month", Modifier.padding(top = 8.dp, end = 16.dp), style = Type.item, color = palette.body)
    }
}
