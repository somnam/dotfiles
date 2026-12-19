remove_path() {
    local dir="${1%/}"
    local match=":${dir}:"
    local path=":${PATH}:"
    while [[ "$path" == *"$match"* ]]; do
        path="${path/"$match"/:}"
    done
    path="${path#:}"
    PATH="${path%:}"
}

prepend_path() {
    local dir="${1%/}"
    remove_path "$dir"
    export PATH="${dir}${PATH:+:$PATH}"
}
