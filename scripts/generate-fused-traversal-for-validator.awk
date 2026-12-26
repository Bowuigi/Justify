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

BEGIN {
  FS = "[ :]+"
}

/export const managedError/ {
  alias = $5
  gsub(/'/, "", alias)
  fnameMap[FILENAME] = alias
}

/^export function on/ {
  fun = $3
  sub(/\(.*/, "", fun)
  alias = fnameMap[FILENAME]
  handlers[fun] = 1
  if (!((fun, alias) in callMap)) {
    callMap[fun, alias] = 1
    if (fun in calls) {
      calls[fun] = calls[fun] " " alias
    } else {
      calls[fun] = alias
    }
  }
  if (!(fun in signatureMap)) {
    currentHandler = fun
    signatureMap[currentHandler] = $0
  }
}

/^): void {$/ {
  signatureMap[currentHandler] = signatureMap[currentHandler] "\n" $0
  currentHandler = ""
}

/^  / {
  if (currentHandler) {
    if (currentHandler in args) {
      args[currentHandler] = args[currentHandler] ", " $2
    } else {
      args[currentHandler] = $2
    }
    signatureMap[currentHandler] = signatureMap[currentHandler] "\n" $0
  }
}

END {
  nFiles = sort_keys(fnameMap, fnames)
  nFuns = sort_keys(handlers, funs)

  print "import type * as T from \"@justify/core\""
  print "import type * as C from \"../module-common.ts\""

  for (i = 1; i <= nFiles; i++) {
    fname = fnames[i]
    printf "import * as %s from \"%s\"\n", fnameMap[fname], fname
  }

  printf "\nexport type PushedError ="
  for (i = 1; i <= nFiles; i++) {
    printf " | %s.PushedError", fnameMap[fnames[i]]
  }
  print ";"

  for (i = 1; i <= nFuns; i++) {
    fun = funs[i]
    print ""
    print signatureMap[fun]
    nAliases = split(calls[fun], rawAliases, " ")
    delete aliasMap
    for (j = 1; j <= nAliases; j++) {
      aliasMap[rawAliases[j]] = 1
    }
    nSorted = sort_keys(aliasMap, aliases)
    for (j = 1; j <= nSorted; j++) {
      printf "  %s.%s(%s);\n", aliases[j], fun, args[fun]
    }
    print "}"
  }

  print "\nexport function formatError(err: PushedError): C.ModuleErrorInfo {"
  print "  switch (err.moduleId) {"
  for (i = 1; i <= nFiles; i++) {
    alias = fnameMap[fnames[i]]
    printf "    case \"%s\": return %s.formatError(err);\n", alias, alias
  }
  print "  }"
  print "}"
}
