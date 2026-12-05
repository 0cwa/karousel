class MockQmlTimer {
    public readonly __brand = "QmlObject";

    public interval = 0;
    public readonly triggered = new MockQSignal<[]>();
    public restartCount = 0;
    public destroyed = false;

    public restart() {
        if (this.destroyed) {
            return;
        }

        this.restartCount++;
        if (mockQmlTimerEnabled) {
            // no need to wait in tests, just fire immediately
            this.triggered.fire();
        }
    };

    public destroy() {
        this.destroyed = true;
    }

    // Test-only hook for a synthetic callback delivery after destruction. This
    // does not model QML timer scheduling.
    public fireAfterDestroy() {
        this.triggered.fire();
    }
}
