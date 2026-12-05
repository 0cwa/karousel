class MockQt {
    public readonly __brand = "Qt";

    private shortcuts = new Map<string, MockShortcutHandler>();
    private readonly timers: MockQmlTimer[] = [];

    public point(x: number, y: number) {
        return new MockQmlPoint(x, y);
    }

    public rect(x: number, y: number, width: number, height: number) {
        return new MockQmlRect(x, y, width, height);
    }

    public createQmlObject(qml: string, parent: QmlObject): QmlObject {
        if (qml.includes("Timer")) {
            const timer = new MockQmlTimer();
            this.timers.push(timer);
            return timer;
        } else if (qml.includes("ShortcutHandler")) {
            const shortcutName = MockQt.extractShortcutName(qml);
            const shortcutHandler = new MockShortcutHandler();
            this.shortcuts.set(shortcutName, shortcutHandler);
            return shortcutHandler;
        } else {
            throw new Error("Unexpected qml string: " + qml);
        }
    }

    public getTimers(interval?: number) {
        return interval === undefined ? this.timers.slice() : this.timers.filter(timer => timer.interval === interval);
    }

    public fireTimerCallbacksAfterDestroy(interval: number) {
        for (const timer of this.getTimers(interval)) {
            timer.fireAfterDestroy();
        }
    }

    public fireShortcut(shortcutName: string) {
        const shortcutHandler = this.shortcuts.get(shortcutName);
        if (shortcutHandler === undefined) {
            Assert.assert(false);
            return;
        }
        shortcutHandler.activated.fire();
    }

    private static extractShortcutName(qml: string) {
        const nameLine = qml.split("\n").find((line) => line.trimStart().startsWith("name:"));
        if (nameLine === undefined) {
            Assert.assert(false);
            return "";
        }
        return nameLine.substring(
            nameLine.indexOf('"') + 1,
            nameLine.lastIndexOf('"'),
        );
    }
}
