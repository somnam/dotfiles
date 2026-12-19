if command -v rg > /dev/null; then
    if [[ -r "$HOME/.config/rg/ripgreprc" ]]; then
        export RIPGREP_CONFIG_PATH="$HOME/.config/rg/ripgreprc"
    fi

    rgpy() {
        rg --type py "$@"
    }
fi
