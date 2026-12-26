# Composition patterns

Run for `poc` always; for `component` only when complex (wraps a multi-part headless primitive, needs a compound API, delegates rendering to the consumer, or owns controlled/uncontrolled state). Skip for simple components and `detect`.

Pick **one**:

| Pattern | Choose when |
| ------- | ----------- |
| Function as child / render prop | Component owns data/state, consumer owns markup |
| Compound namespaced (`createNamespaceComponent`) | Sub-parts the consumer arranges (`Card.Header`, `Card.Body`) |
| `-core` primitive + smart layer | Wraps a multi-part headless library behind a simpler prop API |
| Controlled / uncontrolled (`value`/`onValueChange`, `open`/`onOpenChange`) | Parent sometimes owns state |
| `asChild` / Slot | Styling applies to a consumer-provided element |
| Headless hook + presentational | Logic reused across visually different components |

Output: pattern name, two-sentence rationale, API sketch (TS props + one usage snippet). POC: add "Future implementation" — which design-system components it becomes and in which layer.
