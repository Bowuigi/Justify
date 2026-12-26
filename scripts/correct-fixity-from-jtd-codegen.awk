BEGIN {
  on_enum = 0
  handled = 0
}

/\}/ {
  if (on_enum) {
    on_enum = 0
    print ";"
    handled = 1
  }
}

/enum/ {
  on_enum = 1
  line = $0
  sub(/^export enum /, "export type ", line)
  sub(/ \{$/, " =", line)
  print line
  handled = 1
}

/^  / {
  if (on_enum) {
    line = $0
    sub(/^  [^ ]+ = /, "", line)
    sub(/,$/, "", line)
    print "| " line
    handled = 1
  }
}

{
  if (handled) {
    handled = 0
  } else {
    print $0
  }
}
