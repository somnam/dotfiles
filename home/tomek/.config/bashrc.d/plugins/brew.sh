if [[ -f /opt/homebrew/bin/brew ]] ; then
    brew_prefix="$(/opt/homebrew/bin/brew --prefix 2>/dev/null)"
    [[ -n "${brew_prefix}" ]] || { unset brew_prefix; return; }
    remove_path "${brew_prefix}/bin"
    remove_path "${brew_prefix}/sbin"
    eval "$(/opt/homebrew/bin/brew shellenv)"
    unset brew_prefix
fi

if [[ -d "${HOMEBREW_PREFIX:-}/opt/openjdk/bin" ]]; then
    prepend_path "${HOMEBREW_PREFIX}/opt/openjdk/bin"
fi

if [[ -d "${HOMEBREW_PREFIX:-}/opt/libpq/bin" ]]; then
    prepend_path "${HOMEBREW_PREFIX}/opt/libpq/bin"
fi
