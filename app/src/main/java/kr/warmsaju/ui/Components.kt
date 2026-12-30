package kr.warmsaju.ui

import android.view.accessibility.AccessibilityManager
import androidx.annotation.DrawableRes
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.CubicBezierEasing
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.WindowInsetsSides
import androidx.compose.foundation.layout.asPaddingValues
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.ime
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.only
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBars
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.MutableState
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.nestedscroll.NestedScrollConnection
import androidx.compose.ui.input.nestedscroll.NestedScrollSource
import androidx.compose.ui.input.nestedscroll.nestedScroll
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.isTraversalGroup
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.traversalIndex
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import kr.warmsaju.R
import kr.warmsaju.data.Span

val OneEasing = CubicBezierEasing(0.22f, 0.25f, 0f, 1f)
val CardShape = RoundedCornerShape(26.dp)
private val BarHeight = 56.dp
private val MaxWidth = 640.dp

/** 위는 보는 영역, 아래는 누르는 영역. 스크롤하면 큰 제목이 접히고 작은 제목이 상단 바에 나타난다. */
@Composable
fun OneScreen(
    title: String,
    onBack: (() -> Unit)? = null,
    subtitle: String = "",
    actions: @Composable RowScope.() -> Unit = {},
    header: (@Composable ColumnScope.() -> Unit)? = null,
    bottom: (@Composable () -> Unit)? = null,
    hideBottomOnScroll: Boolean = false,
    listState: LazyListState = rememberLazyListState(),
    pinned: (@Composable () -> Unit)? = null,
    content: LazyListScope.() -> Unit,
) {
    var scrollingDown by remember { mutableStateOf(false) }
    val connection = remember {
        object : NestedScrollConnection {
            override fun onPreScroll(available: Offset, source: NestedScrollSource): Offset {
                if (available.y < -2f) scrollingDown = true else if (available.y > 2f) scrollingDown = false
                return Offset.Zero
            }
        }
    }
    val collapsed by remember(header == null) {
        derivedStateOf { header == null || listState.firstVisibleItemIndex > 0 || listState.firstVisibleItemScrollOffset > (listState.layoutInfo.visibleItemsInfo.firstOrNull()?.size ?: 0) * 0.6f }
    }
    val bottomVisible by remember(hideBottomOnScroll, listState) { derivedStateOf { !hideBottomOnScroll || !scrollingDown || !listState.canScrollForward } }
    val status = WindowInsets.statusBars.asPaddingValues().calculateTopPadding()
    val navigation = WindowInsets.navigationBars.asPaddingValues().calculateBottomPadding()
    val typing = WindowInsets.ime.getBottom(LocalDensity.current) > 0
    // 화면을 읽어 주는 동안에는 막대가 글을 가리지 않게 목록 아래에 둔다.
    val listening = touchExploration()

    BoxWithConstraints(
        Modifier.fillMaxSize().background(palette.background).nestedScroll(connection)
            .windowInsetsPadding(WindowInsets.safeDrawing.only(WindowInsetsSides.Horizontal)),
        contentAlignment = Alignment.TopCenter,
    ) {
        // 펼친 상단 바의 높이. 낮은 화면(가로)에서는 펼치지 않는다.
        val expanded = when {
            maxHeight < 480.dp -> 0.dp
            maxHeight >= 960.dp -> maxHeight * 0.25f
            maxHeight >= 780.dp -> maxHeight * 0.36f
            else -> maxHeight * 0.40f
        }
        val bar: @Composable () -> Unit = {
            Box(Modifier.windowInsetsPadding(WindowInsets.navigationBars).padding(bottom = 16.dp, start = 24.dp, end = 24.dp, top = if (listening) 8.dp else 28.dp).widthIn(max = 480.dp)) { bottom?.invoke() }
        }
        Column(horizontalAlignment = Alignment.CenterHorizontally) {
            LazyColumn(
                Modifier.widthIn(max = MaxWidth).fillMaxWidth().weight(1f).imePadding().semantics { isTraversalGroup = true },
                state = listState,
                contentPadding = PaddingValues(start = 10.dp, end = 10.dp, top = status + BarHeight, bottom = if (bottom == null) navigation + 32.dp else if (listening) 16.dp else navigation + 104.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                if (header != null) item(key = "header") {
                    Column(
                        Modifier.fillMaxWidth().heightIn(min = (expanded - status - BarHeight).coerceAtLeast(0.dp)).padding(horizontal = 20.dp, vertical = 20.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.Center,
                        content = header,
                    )
                }
                content()
            }
            if (listening && bottom != null && !typing) Box(Modifier.semantics { isTraversalGroup = true; traversalIndex = 1f }) { bar() }
        }
        Column(Modifier.semantics { isTraversalGroup = true; traversalIndex = -1f }.fillMaxWidth().background(palette.background).padding(top = status)) { Row(
            Modifier.fillMaxWidth().heightIn(min = BarHeight).padding(horizontal = 8.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            if (onBack != null) IconAction(R.drawable.ic_back, "뒤로", onBack)
            val alpha by androidx.compose.animation.core.animateFloatAsState(if (collapsed) 1f else 0f, tween(200, easing = OneEasing), label = "title")
            Column(Modifier.weight(1f).padding(horizontal = if (onBack != null) 4.dp else 16.dp)) {
                // 둘째 줄이 있으면, 큰 제목이 보이는 동안 그 줄만 가운데에 둔다.
                if (collapsed || subtitle.isEmpty()) Text(title, Modifier.alpha(alpha).then(if (header == null) Modifier.semantics { heading() } else Modifier), style = Type.bar, color = palette.title, maxLines = 1, overflow = TextOverflow.Ellipsis)
                if (subtitle.isNotEmpty()) Text(subtitle, style = Type.small, color = palette.sub, maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
            actions()
        }
            if (pinned != null && collapsed && expanded > 0.dp) pinned()
        }
        // 글자를 넣는 동안에는 막대를 치운다. 쓰는 칸을 가린다.
        if (bottom != null && !listening && !typing) AnimatedVisibility(
            bottomVisible, Modifier.align(Alignment.BottomCenter).semantics { isTraversalGroup = true; traversalIndex = 1f },
            enter = slideInVertically(tween(300, easing = OneEasing)) { it } + fadeIn(), exit = slideOutVertically(tween(300, easing = OneEasing)) { it } + fadeOut(),
        ) {
            // 막대 뒤로 지나가는 글자가 어지럽지 않게 바탕색으로 옅게 덮는다.
            Box(Modifier.fillMaxWidth().background(Brush.verticalGradient(0f to palette.background.copy(alpha = 0f), 0.5f to palette.background.copy(alpha = 0.92f), 1f to palette.background)), Alignment.TopCenter) {
                bar()
            }
        }
    }
}

@Composable
private fun touchExploration(): Boolean {
    val manager = LocalContext.current.getSystemService(AccessibilityManager::class.java)
    var on by remember { mutableStateOf(manager.isTouchExplorationEnabled) }
    DisposableEffect(manager) {
        val listener = AccessibilityManager.TouchExplorationStateChangeListener { on = it }
        manager.addTouchExplorationStateChangeListener(listener)
        onDispose { manager.removeTouchExplorationStateChangeListener(listener) }
    }
    return on
}

@Composable
fun IconAction(@DrawableRes icon: Int, label: String, onClick: () -> Unit) {
    IconButton(onClick, Modifier.size(48.dp)) { Icon(painterResource(icon), label, tint = palette.title) }
}

@Composable
fun CardBox(modifier: Modifier = Modifier, color: Color = palette.card, padding: PaddingValues = PaddingValues(24.dp), content: @Composable ColumnScope.() -> Unit) {
    Column(modifier.fillMaxWidth().clip(CardShape).background(color).padding(padding), content = content)
}

/** 카드와 카드를 잇는 한마디. */
@Composable
fun Bridge(text: String) {
    Text(text, Modifier.fillMaxWidth().padding(start = 24.dp, end = 24.dp, top = 20.dp).semantics { heading() }, style = Type.strong, color = palette.title)
}

/** 바닥에 떠 있는 알약 막대. 늘 버튼 두 개를 담는다. */
@Composable
fun PillBar(left: String, onLeft: (() -> Unit)?, right: String, enabled: Boolean = true, onRight: () -> Unit) {
    Row(
        Modifier.fillMaxWidth().shadow(8.dp, CircleShape).clip(CircleShape).background(palette.card).border(1.dp, palette.line, CircleShape).padding(6.dp),
        horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically,
    ) {
        if (onLeft != null) BarButton(left, palette.title, Color.Transparent, Modifier.weight(1f), onClick = onLeft)
        BarButton(right, if (enabled) palette.onAccent else palette.sub, if (enabled) palette.accent else palette.track, Modifier.weight(if (onLeft != null) 1.4f else 1f), enabled, onRight)
    }
}

@Composable
private fun BarButton(text: String, color: Color, background: Color, modifier: Modifier, enabled: Boolean = true, onClick: () -> Unit) {
    Box(modifier.clip(CircleShape).background(background).clickable(enabled, role = Role.Button, onClick = onClick).heightIn(min = 48.dp).padding(horizontal = 12.dp, vertical = 8.dp), Alignment.Center) {
        Text(text, style = Type.strong, color = color, textAlign = TextAlign.Center, maxLines = 2, overflow = TextOverflow.Ellipsis)
    }
}

@Composable
fun FilledButton(text: String, modifier: Modifier = Modifier, onClick: () -> Unit) {
    Box(modifier.clip(CircleShape).background(palette.accent).clickable(role = Role.Button, onClick = onClick).heightIn(min = 52.dp).padding(horizontal = 32.dp, vertical = 12.dp), Alignment.Center) {
        Text(text, style = Type.strong, color = palette.onAccent, textAlign = TextAlign.Center)
    }
}

@Composable
fun SoftButton(text: String, modifier: Modifier = Modifier, onClick: () -> Unit) {
    Box(modifier.clip(CircleShape).background(palette.accentSoft).clickable(role = Role.Button, onClick = onClick).heightIn(min = 48.dp).padding(horizontal = 20.dp, vertical = 10.dp), Alignment.Center) {
        Text(text, style = Type.strong, color = palette.accent, textAlign = TextAlign.Center)
    }
}

@Composable
fun TextAction(text: String, onClick: () -> Unit) {
    Box(Modifier.clip(CircleShape).clickable(role = Role.Button, onClick = onClick).heightIn(min = 48.dp).padding(horizontal = 12.dp), Alignment.Center) {
        Text(text, style = Type.label, color = palette.accent)
    }
}

@Composable
fun Divider() = Box(Modifier.fillMaxWidth().heightIn(min = 1.dp).background(palette.line))

/** 태어난 시각을 모를 때, 열두 시각 가운데 하나라도 다르게 나오는 글에 붙인다. */
@Composable
fun VariesTag(modifier: Modifier = Modifier) {
    Text("시각에 따라 달라요", modifier.clip(CircleShape).border(1.dp, palette.edge, CircleShape).padding(horizontal = 10.dp, vertical = 3.dp), style = Type.small, color = palette.sub)
}

class VerdictLook(val mark: String, val fill: Color, val ink: Color, val edge: Color)

/** 길흉은 색이 아니라 모양과 글자로 나눈다. 반가운 쪽을 채우고 조심은 테두리만 둔다. 바꿀 수 없는 지난 때는 옅은 글자로만 적는다. */
fun verdictLook(p: Palette, verdict: String, past: Boolean = false): VerdictLook {
    val mark = when (verdict) { "순조" -> "○"; "살핌" -> "△"; "조심" -> "!"; else -> "–" }
    return when {
        past -> VerdictLook(mark, Color.Transparent, p.sub, Color.Transparent)
        verdict == "순조" -> VerdictLook(mark, p.accent, p.onAccent, p.accent)
        verdict == "살핌" || verdict == "조심" -> VerdictLook(mark, Color.Transparent, p.title, p.title)
        else -> VerdictLook(mark, Color.Transparent, p.sub, p.edge)
    }
}

@Composable
fun VerdictTag(verdict: String, past: Boolean = false) {
    val look = verdictLook(palette, verdict, past)
    Row(
        // 따로 초점을 받지 않고, 놓인 줄과 함께 읽힌다.
        Modifier.clip(CircleShape).background(look.fill).border(1.dp, look.edge, CircleShape)
            .padding(horizontal = if (past) 0.dp else 10.dp, vertical = 3.dp).clearAndSetSemantics { contentDescription = verdict },
        horizontalArrangement = Arrangement.spacedBy(4.dp),
    ) {
        Text(look.mark, style = Type.small.copy(fontWeight = FontWeight.Bold), color = look.ink)
        Text(verdict, style = Type.small.copy(fontWeight = FontWeight.SemiBold), color = look.ink)
    }
}

@Composable
fun Rich(spans: List<Span>, modifier: Modifier = Modifier, style: TextStyle = Type.body, color: Color = palette.body) {
    Text(buildAnnotatedString { spans.forEach { if (it.b) withStyle(SpanStyle(fontWeight = FontWeight.SemiBold)) { append(it.t) } else append(it.t) } }, modifier, style = style, color = color)
}

@Composable
fun OverflowMenu(vararg items: Pair<String, () -> Unit>, label: String = "옵션 더보기", state: MutableState<Boolean> = remember { mutableStateOf(false) }) {
    var open by state
    Box {
        IconAction(R.drawable.ic_more, label) { open = true }
        DropdownMenu(open, { open = false }, shape = RoundedCornerShape(20.dp), containerColor = palette.raised) {
            items.forEach { (label, action) ->
                DropdownMenuItem({ Text(label, style = Type.item, color = palette.title) }, { open = false; action() }, contentPadding = PaddingValues(horizontal = 24.dp))
            }
        }
    }
}

/** 한 손으로 닿도록 아래에 뜨는 확인 창. */
@Composable
fun ConfirmDialog(title: String, text: String, confirm: String, onDismiss: () -> Unit, cancel: String = "취소", danger: Boolean = true, onConfirm: () -> Unit) {
    Dialog(onDismiss, DialogProperties(usePlatformDefaultWidth = false)) {
        Box(Modifier.fillMaxSize().clickable(interactionSource = null, indication = null, onClick = onDismiss), Alignment.BottomCenter) {
            Column(
                Modifier.padding(12.dp).widthIn(max = 480.dp).fillMaxWidth().clip(CardShape).background(palette.card).clickable(interactionSource = null, indication = null) {}.padding(24.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                Text(title, Modifier.semantics { heading() }, style = Type.bar, color = palette.title)
                Text(text, style = Type.body, color = palette.body)
                Row(Modifier.padding(top = 8.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    BarButton(cancel, palette.title, palette.background, Modifier.weight(1f), onClick = onDismiss)
                    BarButton(confirm, if (danger) palette.card else palette.onAccent, if (danger) palette.error else palette.accent, Modifier.weight(1f), onClick = onConfirm)
                }
            }
        }
    }
}
