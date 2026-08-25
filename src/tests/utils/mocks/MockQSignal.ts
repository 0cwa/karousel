class MockQSignal<T extends unknown[]> {
    public readonly __brand = "QSignal";

    private readonly handlers = new Set<(...args: [...T]) => void>();

    public connect(handler: (...args: [...T]) => void) {
        this.handlers.add(handler);
    };

    public disconnect(handler: (...args: [...T]) => void) {
        this.handlers.delete(handler);
    };

    public getListenerCount() {
        return this.handlers.size;
    }

    // Test-only hook for a signal delivery that was queued before disconnect.
    // The mock has no event loop, so callers invoke the returned delivery
    // function explicitly.
    public queue(...args: [...T]) {
        const handlers = Array.from(this.handlers);
        return () => {
            for (const handler of handlers) {
                handler(...args);
            }
        };
    }

    public fire(...args: [...T]) {
        for (const handler of this.handlers) {
            handler(...args);
        }
    }
}
