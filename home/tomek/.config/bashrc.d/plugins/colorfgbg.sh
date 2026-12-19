
guess-colorfgbg () {
    if [[ -n "${COLORFGBG-}" ]]; then
        return 0
    fi
    if [[ $- != *i* ]]; then
        return 0
    fi

    local saved prefix bg
    saved="$(stty -g 2>/dev/null)" || return 0
    stty -echo
    printf '\x1b]11;?\x07'
    IFS=: read -t 0.1 -d $'\a' prefix bg
    stty "$saved"
    if [[ ${bg:0:1} =~ [01234567] ]]; then
        export COLORFGBG='15;0'
    else
        export COLORFGBG='0;15'
    fi
}

guess-colorfgbg
