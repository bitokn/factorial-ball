# factorial-ball

A small Python and Pygame physics simulation that races bouncing balls side by side to compare how fast different damage growth functions (such as `fib(n)` vs. `n!`) break through a stack of destructible boxes.

## How It Works

- Each entry in the config spawns an independent `800×600` simulation panel rendered side by side.
- A ball drops under constant gravity (`980 px/s²`) onto full-width horizontal boxes stacked from the bottom up.
- Motion uses Velocity Verlet integration with vertical velocity normalization on each bounce to conserve vertical mechanical energy across discrete frames.
- On every box hit, the ball deals `damage_fn(n)` damage where `n` is the 1-indexed bounce count (`1, 2, 3, ...`), subtracting it from the box's health.
- When all boxes are destroyed (`health <= 0`) and the ball hits the floor, that simulation stops, displays its elapsed time, and prints it to stdout.

## Running It

Requires Python 3 and `pygame` (tested with Python 3.11 and `pygame 2.6.1`).

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install pygame

python main.py              # uses config.json
python main.py custom.json  # uses a custom config file
```

Close the window at any time, or press any key once all simulations finish to exit.

## Configuration

Simulations are configured via a JSON file (default: `config.json`):

```json
{
  "healths": ["1e15", "1e10", "1e3"],
  "simulations": [
    { "label": "fib(n)", "damage_fn": "fib(n)" },
    { "label": "n!", "damage_fn": "factorial(n)" }
  ]
}
```

- `healths`: List of box health values stacked from **bottom to top** (in the example above, `1e3` is on top and `1e15` is on the bottom). Accepts numbers or scientific-notation strings.
- `simulations`: List of panels to race side by side:
  - `label` (optional): Title shown above the panel and on the completion overlay. Defaults to `damage_fn`.
  - `damage_fn`: Python expression evaluated for bounce number `n` (1-indexed). Available names include `n`, `fib(n)`, `factorial(n)`, `math`, and all public functions from Python's `math` module (e.g., `2**n`, `n**3`, `factorial(n)`).

## Status & Limitations

- **Experimental prototype:** Built to explore a bouncing-ball growth-rate comparison; there is no automated test suite or packaged CLI.
- **Config evaluation (`eval`):** `damage_fn` strings are executed using Python's `eval()`. Only run config files you trust.
- **Fixed layout:** Each simulation panel is fixed at `800×600` pixels; adding many simulations side by side can exceed screen width.
- **Per-frame damage evaluation:** `damage_fn` is currently evaluated each frame inside `Simulation.update` rather than only on impact, so very slow or large expressions at high `n` can affect frame rate.

## License

MIT — see [LICENSE](LICENSE).
