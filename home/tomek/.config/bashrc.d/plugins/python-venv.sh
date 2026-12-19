python_venv_hook()
{
    local retval=$?

    local venv_dir="" candidate
    for candidate in .venv venv .env; do
        if [[ -f "$candidate/bin/activate" ]]; then
            venv_dir="$candidate"
            break
        fi
    done

    if [[ -n "${VIRTUAL_ENV:-}" ]]; then
        if [[ -n "$venv_dir" && "${VIRTUAL_ENV}" -ef "$venv_dir" ]]; then
            return "$retval"
        fi
        if type deactivate &>/dev/null; then
            deactivate
        fi
    fi

    unset -v VIRTUAL_ENV_PROMPT

    if [[ -n "$venv_dir" ]]; then
        source "$venv_dir/bin/activate"
        if [[ -n "${VIRTUAL_ENV:-}" && -z "${VIRTUAL_ENV_PROMPT:-}" ]]; then
            VIRTUAL_ENV_PROMPT="$(basename "$venv_dir")"
            export VIRTUAL_ENV_PROMPT
        fi
    fi

    return "$retval"
}

if [[ ! "${PROMPT_COMMAND-}" =~ python_venv_hook ]]; then
    PROMPT_COMMAND="python_venv_hook${PROMPT_COMMAND:+; $PROMPT_COMMAND}"
fi
