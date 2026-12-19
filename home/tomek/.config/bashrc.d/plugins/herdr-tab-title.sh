[[ "${HERDR_ENV-}" == 1 && -n "${HERDR_TAB_ID-}" && -x "${HERDR_BIN_PATH-}" ]] || return

__herdr_tab_title_set()
{
    local dir="${PWD##*/}"
    local label="${dir:-$PWD}"
    [[ "$label" == "${__herdr_tab_title_last-}" ]] && return
    __herdr_tab_title_last="$label"
    "$HERDR_BIN_PATH" tab rename "$HERDR_TAB_ID" "$label" >/dev/null 2>&1
}

__herdr_tab_title_precmd()
{
    local retval=$?
    __herdr_tab_title_set
    return $retval
}

if [[ ! "${PROMPT_COMMAND-}" =~ __herdr_tab_title_precmd ]]; then
    PROMPT_COMMAND="${PROMPT_COMMAND:+$PROMPT_COMMAND; }__herdr_tab_title_precmd"
fi
