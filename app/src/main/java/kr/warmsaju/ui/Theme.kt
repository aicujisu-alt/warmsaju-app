package kr.warmsaju.ui

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.text.selection.LocalTextSelectionColors
import androidx.compose.foundation.text.selection.TextSelectionColors
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.PlatformTextStyle
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.intl.LocaleList
import androidx.compose.ui.text.style.LineBreak
import androidx.compose.ui.text.style.LineHeightStyle
import androidx.compose.ui.unit.TextUnit
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.sp

/** 설계 §4 '시각 규격'의 색. 글자색은 카드와 옅은 바탕 위에서 4.5:1을 넘는다. */
class Palette(
    val background: Color, val card: Color, val title: Color, val body: Color, val sub: Color,
    val line: Color, val edge: Color, val raised: Color, val track: Color, val error: Color, val accent: Color, val onAccent: Color, val accentSoft: Color,
    private val elements: Map<String, Pair<Color, Color>>,
) {
    fun element(name: String) = elements.getValue(name)
}

val LightPalette = Palette(
    background = Color(0xFFF3F3F5), card = Color(0xFFFCFCFF), title = Color(0xFF010102), body = Color(0xFF252528), sub = Color(0xFF636368),
    line = Color(0xFFE4E4E7), edge = Color(0xFF8E8E93), raised = Color(0xFFFCFCFF), track = Color(0xFFE4E4E7), error = Color(0xFFC9302A), accent = Color(0xFF7A3E8E), onAccent = Color.White, accentSoft = Color(0xFFF3E8F6),
    elements = mapOf(
        "목" to (Color(0xFF1E7A3C) to Color(0xFFE3F3E7)), "화" to (Color(0xFFC2302A) to Color(0xFFFBE7E5)),
        "토" to (Color(0xFF7D5A00) to Color(0xFFF7EDD3)), "금" to (Color(0xFF5A616B) to Color(0xFFECEEF1)),
        "수" to (Color(0xFF1F5FBF) to Color(0xFFE3EDFB)),
    ),
)

private val DarkPalette = Palette(
    background = Color(0xFF010102), card = Color(0xFF17171A), title = Color(0xFFFCFCFF), body = Color(0xFFE9E9EC), sub = Color(0xFFB7B7BB),
    line = Color(0xFF3A3A3D), edge = Color(0xFF8E8E93), raised = Color(0xFF2B2B2F), track = Color(0xFF010102), error = Color(0xFFF56962), accent = Color(0xFFD9A6E8), onAccent = Color(0xFF2B1033), accentSoft = Color(0xFF36233D),
    elements = mapOf(
        "목" to (Color(0xFF6FCF8B) to Color(0xFF1C3324)), "화" to (Color(0xFFFF9088) to Color(0xFF3D201E)),
        "토" to (Color(0xFFE3B341) to Color(0xFF372C12)), "금" to (Color(0xFFC3C8D0) to Color(0xFF2C2F34)),
        "수" to (Color(0xFF8AB8FF) to Color(0xFF1A2A42)),
    ),
)

private val LocalPalette = staticCompositionLocalOf { LightPalette }
val palette: Palette @Composable get() = LocalPalette.current

// 낱말 가운데서 줄이 바뀌지 않게 하고, 한자는 한국 자형으로 그린다.
private fun style(size: TextUnit, line: Float, weight: FontWeight = FontWeight.Normal) = TextStyle(
    fontSize = size, lineHeight = line.em, fontWeight = weight, localeList = LocaleList("ko-KR"),
    lineBreak = LineBreak(LineBreak.Strategy.HighQuality, LineBreak.Strictness.Strict, LineBreak.WordBreak.Phrase),
    lineHeightStyle = LineHeightStyle(LineHeightStyle.Alignment.Center, LineHeightStyle.Trim.None),
    platformStyle = PlatformTextStyle(includeFontPadding = false),
)

object Type {
    val hero = style(34.sp, 1.25f, FontWeight.SemiBold)
    val section = style(22.sp, 1.35f, FontWeight.SemiBold)
    val opening = style(20.sp, 1.5f, FontWeight.Medium)
    val bar = style(19.sp, 1.3f, FontWeight.SemiBold)
    val body = style(17.sp, 1.65f)
    val item = style(17.sp, 1.4f)
    val strong = style(17.sp, 1.4f, FontWeight.SemiBold)
    val label = style(14.sp, 1.4f, FontWeight.SemiBold)
    val small = style(13.sp, 1.5f)
    val hanja = style(30.sp, 1.15f, FontWeight.Medium)
}

@Composable
fun SajuTheme(content: @Composable () -> Unit) {
    val dark = isSystemInDarkTheme()
    val p = if (dark) DarkPalette else LightPalette
    val base = if (dark) darkColorScheme() else lightColorScheme()
    MaterialTheme(
        colorScheme = base.copy(
            primary = p.accent, onPrimary = p.onAccent, primaryContainer = p.accentSoft, onPrimaryContainer = p.accent,
            background = p.background, onBackground = p.body, surface = p.card, onSurface = p.body, onSurfaceVariant = p.sub,
            surfaceContainer = p.card, surfaceContainerLow = p.card, surfaceContainerHigh = p.card, outline = p.line, error = p.error,
        ),
    ) {
        CompositionLocalProvider(
            LocalPalette provides p,
            LocalTextSelectionColors provides TextSelectionColors(p.accent, p.accent.copy(alpha = 0.3f)),
            content = content,
        )
    }
}
