package kr.warmsaju.data

data class Place(val region: String, val name: String, val longitude: Double, val aliases: List<String> = emptyList()) {
    // 중구·고성군처럼 겹치는 이름이 있어 시·도를 늘 붙인다. 이름이 없으면 시·도 전체다.
    val full get() = if (name.isEmpty()) region else if (name.startsWith(region.take(2))) name else "$region $name"

    /** 옛 이름이나 동네 이름으로 찾았으면 그 이름을 함께 보여 준다. */
    fun matchedAlias(query: String): String? =
        words(query).filterNot(full::contains).firstNotNullOfOrNull { w -> aliases.firstOrNull { it.contains(w) } }
}

fun parsePlaces(tsv: String): List<Place> = tsv.lineSequence().filter { it.isNotBlank() }.map { line ->
    val (region, name, longitude, aliases) = line.split('\t')
    Place(region, name, longitude.toDouble(), aliases.split(' ').filter { it.isNotEmpty() })
}.toList()

private const val CITIES = "서울|부산|대구|인천|광주|대전|울산|세종"
private val CITY = Regex("($CITIES)(특별시|광역시|직할시|시)")
private val JOINED = Regex("($CITIES)(?:특별시|광역시|직할시|시)?(.+)")
private val SHORT = mapOf(
    "충북" to "충청북도", "충남" to "충청남도", "전남" to "전라남도", "경북" to "경상북도", "경남" to "경상남도",
    "전라북도" to "전북", "강원도" to "강원", "제주도" to "제주", "북한" to "이북",
)

/** 띄어 쓴 낱말. '부산시', '경남'처럼 줄이거나 바꿔 부르는 시·도 이름은 목록의 이름에 맞춘다. */
private fun words(query: String) = query.trim().split(Regex("\\s+")).filter { it.isNotEmpty() }
    .map { w -> SHORT[w] ?: CITY.matchEntire(w)?.groupValues?.get(1) ?: w }

/** '부산 중구'처럼 띄어 쓴 낱말이 모두 들어 있는 곳을 찾는다. 시·도마다 '구·군은 모름'을 맨 앞에 둔다. */
fun List<Place>.search(query: String): List<Place> {
    val all = groupBy { it.region }.flatMap { (region, list) ->
        // 시·도 전체는 속한 시·군·구 경도의 가운데 값으로 계산한다.
        val middle = list.map { it.longitude }.sorted()[list.size / 2]
        if (list.size == 1 || region == "이북 지역") list else listOf(Place(region, "", middle)) + list
    }
    fun find(words: List<String>) = all.filter { p -> words.all { w -> p.full.contains(w) || p.aliases.any { it.contains(w) } } }
    val words = words(query)
    // '부산해운대구'처럼 붙여 썼으면 시 이름을 떼고 다시 찾는다.
    return find(words).ifEmpty { find(words.flatMap { w -> JOINED.matchEntire(w)?.destructured?.toList() ?: listOf(w) }) }
}
