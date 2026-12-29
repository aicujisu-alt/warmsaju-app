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
import kr.warmsaju.data.Person

@Composable
fun HomeScreen(people: List<Person>, storeBroken: Boolean, onOpen: (Person) -> Unit, onAdd: () -> Unit, onEdit: (Person) -> Unit, onDelete: (Person) -> Unit, onAbout: () -> Unit) {
    var deleting by rememberSaveable { mutableStateOf<String?>(null) }
    OneScreen(
        title = "따뜻한 사주",
        actions = { OverflowMenu("앱 정보" to onAbout) },
        header = {
            Text("따뜻한 사주", Modifier.semantics { heading() }, style = Type.hero, color = palette.title, textAlign = TextAlign.Center)
            if (people.isNotEmpty()) Text("저장한 사주 ${people.size}개", Modifier.padding(top = 6.dp), style = Type.label, color = palette.sub)
        },
        bottom = { Box(Modifier.fillMaxWidth(), Alignment.Center) { FilledButton("사주 추가", onClick = onAdd) } },
    ) {
        if (storeBroken) item {
            CardBox { Text("저장한 목록을 읽지 못해 빈 목록으로 시작할게요. 원래 파일은 지우지 않고 따로 남겨 뒀어요.", style = Type.body, color = palette.error) }
        }
        if (people.isEmpty()) item {
            CardBox(padding = PaddingValues(horizontal = 24.dp, vertical = 36.dp)) {
                Text("태어난 날을 넣으면\n사주 여덟 글자와 풀이를 보여 드려요.", Modifier.fillMaxWidth(), style = Type.opening, color = palette.title, textAlign = TextAlign.Center)
                Text("입력한 내용은 이 휴대폰에만 저장돼요.", Modifier.fillMaxWidth().padding(top = 12.dp), style = Type.small, color = palette.sub, textAlign = TextAlign.Center)
            }
        }
        items(people, key = { it.id }) { p ->
            PersonCard(p, { onOpen(p) }, { onEdit(p) }, { deleting = p.id })
        }
    }
    people.find { it.id == deleting }?.let { p -> DeleteDialog(p, { deleting = null }) { deleting = null; onDelete(p) } }
}

@Composable
fun DeleteDialog(person: Person, onDismiss: () -> Unit, onConfirm: () -> Unit) =
    ConfirmDialog("${person.name}님의 사주를 지울까요?", "지나온 해에 답한 내용도 함께 지워지고, 되돌릴 수 없어요.", "삭제", onDismiss, onConfirm = onConfirm)

@Composable
private fun PersonCard(p: Person, onOpen: () -> Unit, onEdit: () -> Unit, onDelete: () -> Unit) {
    val menu = remember { mutableStateOf(false) }
    CardBox(Modifier.clip(CardShape).combinedClickable(onLongClickLabel = "수정과 삭제", onLongClick = { menu.value = true }, onClick = onOpen), padding = PaddingValues(start = 24.dp, top = 12.dp, end = 8.dp, bottom = 20.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f).padding(top = 8.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text(p.name, style = Type.bar, color = palette.title)
                Text("${p.birthText} · ${p.timeText}", style = Type.small, color = palette.sub)
            }
            OverflowMenu("정보 수정" to onEdit, "삭제" to onDelete, label = "${p.name}님 옵션", state = menu)
        }
        if (p.alias.isNotEmpty()) Column(Modifier.padding(top = 14.dp, end = 16.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Text(p.alias, style = Type.section, color = palette.accent)
            Text(p.line, style = Type.item, color = palette.body)
        }
    }
}
