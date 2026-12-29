package kr.warmsaju.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import java.io.IOException
import java.io.OutputStream
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kr.warmsaju.data.Person
import kr.warmsaju.data.Report
import kr.warmsaju.share.newSharedFile
import kr.warmsaju.share.sendFile
import kr.warmsaju.share.writeImage
import kr.warmsaju.share.writePdf

@Composable
fun ShareSheet(person: Person, reportFor: suspend (Boolean) -> Report, onDismiss: () -> Unit) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var hide by rememberSaveable { mutableStateOf(false) }
    var status by remember { mutableStateOf("") }
    var working by remember { mutableStateOf(false) }

    fun make(extension: String, mime: String, write: (Report, OutputStream) -> Unit) {
        if (working) return
        working = true; status = "만들고 있어요…"
        scope.launch {
            try {
                val report = reportFor(hide)
                val file = withContext(Dispatchers.IO) {
                    newSharedFile(context, if (hide) "사주 풀이" else "${person.name}님의 사주", extension).also { f -> f.outputStream().use { write(report, it) } }
                }
                sendFile(context, file, mime)
                onDismiss()
            } catch (_: IOException) {
                status = "파일을 만들지 못했어요. 저장 공간을 확인해 주세요."
            } catch (e: CancellationException) {
                throw e
            } catch (_: Exception) {
                status = "풀이를 만들지 못했어요. 앱을 닫았다가 다시 열어 주세요."
            } finally {
                working = false
            }
        }
    }

    Sheet(onDismiss) {
        Column(Modifier.verticalScroll(rememberScrollState()).padding(start = 24.dp, end = 24.dp, bottom = 24.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Text("무엇을 보낼까요?", Modifier.semantics { heading() }, style = Type.bar, color = palette.title)
            Row(Modifier.fillMaxWidth().toggleable(hide, role = Role.Switch) { hide = it }.heightIn(min = 56.dp), verticalAlignment = Alignment.CenterVertically) {
                Text("이름과 생년월일 가리기", Modifier.weight(1f), style = Type.item, color = palette.title)
                Switch(hide, null, colors = SwitchDefaults.colors(checkedTrackColor = palette.accent, checkedThumbColor = palette.onAccent, uncheckedTrackColor = palette.sub, uncheckedThumbColor = palette.card, uncheckedBorderColor = palette.sub))
            }
            if (hide) Text("이름 대신 이미지에는 '나', PDF에는 '당신'으로 나와요. 다만 PDF에 남는 여덟 글자와 나이로 태어난 날을 짐작할 수 있어요.", style = Type.small, color = palette.sub)
            Option("이미지 한 장", if (hide) "별명과 나를 닮은 한 문장" else "별명과 나를 닮은 한 문장, 여덟 글자") { make(".png", "image/png") { r, out -> writeImage(r, person, hide, out) } }
            Option("PDF로 전체 풀이", "처음부터 끝까지 모두") { make(".pdf", "application/pdf") { r, out -> writePdf(r, person, hide, out) } }
            Text(status.ifEmpty { "다른 사람의 사주라면 보내기 전에 한번 물어봐 주세요." }, Modifier.semantics { liveRegion = LiveRegionMode.Polite }, style = Type.small, color = palette.sub)
        }
    }
}

@Composable
private fun Option(title: String, note: String, onClick: () -> Unit) {
    Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(18.dp)).background(palette.background).clickable(role = Role.Button, onClick = onClick).padding(18.dp)) {
        Text(title, style = Type.strong, color = palette.title)
        Text(note, style = Type.small, color = palette.sub)
    }
}
