function sort_keys(map, out,    n, i, j, key, tmp) {
  n = 0
  for (key in map) {
    out[++n] = key
  }
  for (i = 2; i <= n; i++) {
    tmp = out[i]
    j = i - 1
    while (j >= 1 && out[j] > tmp) {
      out[j + 1] = out[j]
      j--
    }
    out[j + 1] = tmp
  }
  return n
}

/^export (type|interface)/ {
  name = $3
  sub(/[^a-zA-Z0-9_].*/, "", name)
  typedefs[name] = FILENAME
}

END {
  n = sort_keys(typedefs, names)
  for (i = 1; i <= n; i++) {
    def = names[i]
    printf "export type { %s } from \"%s\";\n", def, typedefs[def]
  }
}
