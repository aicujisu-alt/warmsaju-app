package kr.warmsaju.share

import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.provider.CalendarContract
import java.time.LocalDate
import java.time.LocalTime
import java.time.ZoneOffset
import kr.warmsaju.data.GoodTime

/**
 * 달력 앱을 날짜가 채워진 채로 연다. 저장은 사용자가 하므로 권한이 필요 없다. 달력 앱이 없으면 false.
 * 달력은 다른 사람과 함께 쓰기도 해서 이름은 적지 않는다.
 */
fun openCalendar(context: Context, time: GoodTime, asOf: String): Boolean = try {
    // 하루 종일 일정을 세계 표준시로 읽는 달력도, 한국 시간으로 읽는 달력도 같은 날을 보이게 하는 시각이다.
    fun at(day: String, clock: LocalTime) = LocalDate.parse(day).atTime(clock).toInstant(ZoneOffset.UTC).toEpochMilli()
    context.startActivity(
        Intent(Intent.ACTION_INSERT).setData(CalendarContract.Events.CONTENT_URI)
            .putExtra(CalendarContract.Events.TITLE, time.title)
            .putExtra(CalendarContract.Events.DESCRIPTION, "'따뜻한 사주' 앱이 $asOf 기준으로 고른 때예요. 참고로만 봐 주세요.")
            .putExtra(CalendarContract.EXTRA_EVENT_ALL_DAY, true)
            .putExtra(CalendarContract.EXTRA_EVENT_BEGIN_TIME, at(time.start, LocalTime.MIDNIGHT))
            .putExtra(CalendarContract.EXTRA_EVENT_END_TIME, at(time.end, LocalTime.of(14, 59))),
    )
    true
} catch (_: ActivityNotFoundException) {
    false
}
