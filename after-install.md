# pengi for Hermes installed

Enable the plugin if you did not install with `--enable`:

```bash
hermes plugins enable pengi
```

Restart Hermes or the gateway after enabling.

In shared gateways, restrict `/pengi` to trusted users with Hermes slash-command access controls; runtime mode is process-local.

Commands:

- `/pengi [lite|full|ultra|off]`
- `/pengi-review [target]`
- `/pengi-audit [target]`
- `/pengi-debt`
- `/pengi-gain`
- `/pengi-help`

All bundled skills from `skills/` are registered under the `pengi:<skill>` namespace (for example `pengi:pengi`, `pengi:pengi-review`, `pengi:architect`, `pengi:verify-this`).
