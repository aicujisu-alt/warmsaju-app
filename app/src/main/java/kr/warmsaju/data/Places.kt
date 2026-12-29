package kr.warmsaju.data

data class Place(val region: String, val name: String, val longitude: Double, val aliases: List<String>) {
    // 중구·고성군처럼 겹치는 이름이 있어 시·도를 늘 붙인다.
    val full get() = if (name.startsWith(region.take(2))) name else "$region $name"

    /** 옛 이름으로 찾았으면 그 이름을 함께 보여 준다. */
    fun matchedAlias(query: String): String? =
        if (query.isBlank() || full.contains(query.trim())) null else aliases.firstOrNull { it.contains(query.trim()) }
}

fun parsePlaces(tsv: String): List<Place> = tsv.lineSequence().filter { it.isNotBlank() }.map { line ->
    val (region, name, longitude, aliases) = line.split('\t')
    Place(region, name, longitude.toDouble(), aliases.split(' ').filter { it.isNotEmpty() })
}.toList()

/** '부산 중구'처럼 띄어 쓴 낱말이 모두 들어 있는 곳을 찾는다. */
fun List<Place>.search(query: String): List<Place> {
    val words = query.trim().split(Regex("\\s+")).filter { it.isNotEmpty() }
    return filter { p -> words.all { w -> p.full.contains(w) || p.aliases.any { it.contains(w) } } }
}
