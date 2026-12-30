package kr.warmsaju

import java.time.LocalDate
import kr.warmsaju.data.BirthHour
import kr.warmsaju.data.LunarYear
import kr.warmsaju.ui.checkBirth
import kr.warmsaju.ui.firstLetters
import kr.warmsaju.ui.sameHour
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class BirthTest {
    private val today = LocalDate.of(2026, 12, 29)
    // 1987년 음력: 윤6월이 있다. 6월은 30일, 윤6월은 29일로 둔다.
    private val year = LunarYear(days = List(12) { if (it == 5) 30 else 29 }, leapMonth = 6, leapDays = 29)
    private fun solar(digits: String) = checkBirth(digits, false, false, null, today)
    private fun lunar(digits: String, leap: Boolean = false) = checkBirth(digits, true, leap, year, today)

    @Test fun `양력 날짜를 검사한다`() {
        assertEquals(LocalDate.of(1990, 5, 5), solar("19900505").solar)
        assertEquals(LocalDate.of(2024, 2, 29), solar("20240229").solar)
        assertEquals(today, solar("20261229").solar)
        for (wrong in listOf("", "1990050", "18991231", "20270101", "20261230", "19901301", "19900001", "19900230", "20230229", "19900500")) {
            assertNotNull(wrong, solar(wrong).error); assertNull(wrong, solar(wrong).solar)
        }
    }

    @Test fun `여섯 자리로 적으면 태어난 해를 네 자리로 적으라고 알린다`() {
        assertTrue(solar("580312").error!!.contains("네 자리"))
        assertTrue(solar("5803").error!!.contains("여덟 자리"))
    }

    @Test fun `음력은 그달의 날수까지만 받고 윤달이 있을 때만 묻는다`() {
        assertNull(lunar("19870630").error); assertTrue(lunar("19870630").leapPossible)
        assertNotNull(lunar("19870630", leap = true).error); assertTrue(lunar("19870630", leap = true).leapPossible)
        assertNull(lunar("19870629", leap = true).error)
        assertNotNull(lunar("19870730").error); assertFalse(lunar("19870701").leapPossible)
        // 평달을 고르게 된 달에서는 앞서 고른 윤달을 따지지 않는다.
        assertNull(lunar("19870729", leap = true).error)
    }

    @Test fun `날짜를 바꿔도 고른 시를 지키고 날짜가 갈리는 시는 다시 묻는다`() {
        val plain = listOf(BirthHour("자시", 0, 90, 45), BirthHour("미시", 810, 930, 870), BirthHour("해시", 1290, 1410, 1350), BirthHour("자시", 1410, 1440, 1425))
        val summer = listOf(BirthHour("해시", 0, 30, 15), BirthHour("자시", 30, 150, 90), BirthHour("미시", 870, 990, 930), BirthHour("해시", 1350, 1440, 1395))
        assertEquals(930, sameHour(summer, "미시", 870))
        assertEquals(870, sameHour(plain, "미시", 930))
        assertEquals(90, sameHour(summer, "자시", 45))
        assertEquals(1395, sameHour(summer, "해시", 1350))
        assertNull(sameHour(summer, "자시", 1425)) // 밤 11시 반의 자시는 서머타임 날에는 다음 날의 일이다.
        assertNull(sameHour(plain, "해시", 15))
    }

    @Test fun `긴 이름은 그림 문자를 반으로 자르지 않는다`() {
        assertEquals("홍길동", firstLetters("홍길동", 20))
        assertEquals("가".repeat(19) + "👍", firstLetters("가".repeat(19) + "👍👍", 20))
    }
}
