class MockWorkspace {
    public readonly __brand = "Workspace";

    public activities = ["test-activity"];
    public desktops: KwinDesktop[] = [
        { __brand: "KwinDesktop", id: "desktop1", name: "Desktop 1" },
        { __brand: "KwinDesktop", id: "desktop2", name: "Desktop 2" },
    ];
    public currentActivity = this.activities[0];
    public activeScreen: Output = { __brand: "Output" };
    public screens: Output[] = [this.activeScreen];
    public readonly outputAreas = new Map<Output, MockQmlRect>([[this.activeScreen, screen]]);
    public inferOutputFromFrameGeometry = false;
    public readonly windows: MockKwinClient[] = [];
    public cursorPos = new MockQmlPoint(0, 0);

    private _currentDesktop = this.desktops[0];
    private _activeWindow: KwinClient|null = null;

    public readonly currentDesktopChanged = new MockQSignal<[]>();
    public readonly windowAdded = new MockQSignal<[KwinClient]>();
    public readonly windowRemoved = new MockQSignal<[KwinClient]>();
    public readonly windowActivated = new MockQSignal<[KwinClient|null]>();
    public readonly screensChanged = new MockQSignal<[]>();
    public readonly activitiesChanged = new MockQSignal<[]>();
    public readonly desktopsChanged = new MockQSignal<[]>();
    public readonly currentActivityChanged = new MockQSignal<[]>();
    public readonly virtualScreenSizeChanged = new MockQSignal<[]>();
    public readonly virtualScreenGeometryChanged = new MockQSignal<[]>();

    public clientArea(option: ClientAreaOption, output: Output, kwinDesktop: KwinDesktop) {
        return this.outputAreas.get(output) ?? screen;
    }

    public screenAt(pos: QmlPoint) {
        let closest: Output | null = null;
        let minDistance = Infinity;
        for (const output of this.screens) {
            const area = this.outputAreas.get(output) ?? screen;
            const dx = pos.x - clamp(pos.x, area.x, rectRight(area) - 1);
            const dy = pos.y - clamp(pos.y, area.y, rectBottom(area) - 1);
            const distance = dx * dx + dy * dy;
            if (distance < minDistance) {
                closest = output;
                minDistance = distance;
            }
        }
        return closest;
    }

    public updateOutputFromFrameGeometry(client: MockKwinClient) {
        if (!this.inferOutputFromFrameGeometry) {
            return;
        }
        const frame = client.getActualFrameGeometry();
        const center = new MockQmlPoint(frame.x + frame.width / 2, frame.y + frame.height / 2);
        const output = this.screenAt(center);
        if (output !== null) {
            client.output = output;
        }
    }

    public currentDesktopForScreen?: (output: Output) => KwinDesktop = () => this.currentDesktop;

    public sendClientToScreen(kwinClient: KwinClient, output: Output) {
        (kwinClient as MockKwinClient).output = output;
    }

    public raiseWindow(kwinClient: KwinClient) {}

    public createWindows(...kwinClients: MockKwinClient[]) {
        for (const kwinClient of kwinClients) {
            this.windows.push(kwinClient);
            this.windowAdded.fire(kwinClient);
            this.activeWindow = kwinClient;
        }
    }

    public createClients(n: number) {
        return this.createClientsWithWidths(...Array(n).fill(100));
    }

    public createClientsWithFrames(...frames: MockQmlRect[]) {
        const clients = frames.map(rect => new MockKwinClient(rect));
        clients.forEach((client, index) => client.caption = `Client ${index}`);
        this.createWindows(...clients);
        return clients;
    }

    public createClientsWithWidths(...widths: number[]) {
        return this.createClientsWithFrames(...widths.map(width => new MockQmlRect(randomInt(100), randomInt(100), width, 100+randomInt(400))));
    }

    public removeWindow(window: MockKwinClient) {
        this.activeWindow = null;
        runReorder(
            () => {
                if (this.activeWindow === null) {
                    mockQmlTimerEnabled = false;
                    activateRandomWindowOnDesktop(this.currentDesktop);
                    mockQmlTimerEnabled = true;
                };
            },
            () => this.windows.splice(this.windows.indexOf(window), 1),
            () => this.windowRemoved.fire(window),
        );
    }

    public moveWindow(window: MockKwinClient, ...deltas: QmlPoint[]) {
        this.moveWindowInternal(window, undefined, ...deltas);
    }

    public moveWindowToOutput(window: MockKwinClient, output: Output, ...deltas: QmlPoint[]) {
        this.moveWindowInternal(window, output, ...deltas);
    }

    private moveWindowInternal(window: MockKwinClient, output: Output|undefined, ...deltas: QmlPoint[]) {
        const frame = window.getFrameGeometryCopy();
        window.move = true;
        window.interactiveMoveResizeStarted.fire();
        if (output !== undefined) {
            window.output = output;
        }

        for (const delta of deltas) {
            if (delta.x !== 0) {
                frame.x += delta.x;
            }
            if (delta.y !== 0) {
                frame.y += delta.y;
            }
            runOneOf(
                () => window.getActualFrameGeometry().set(frame),
                () => window.frameGeometry = frame,
            );
        }

        window.move = false;
        window.interactiveMoveResizeFinished.fire();
    }

    public resizeWindow(window: MockKwinClient, edgeResize: boolean, leftEdge: boolean, topEdge: boolean, ...deltas: QmlSize[]) {
        const frame = window.getFrameGeometryCopy();
        if (edgeResize) {
            this.cursorPos = new MockQmlPoint(
                leftEdge ? frame.x : rectRight(frame),
                topEdge ? frame.y : rectBottom(frame),
            );
        } else {
            this.cursorPos = new MockQmlPoint(
                Math.round(frame.x + frame.width/2),
                Math.round(frame.y + frame.height/2),
            );
        }
        window.resize = true;
        window.interactiveMoveResizeStarted.fire();

        for (const delta of deltas) {
            if (delta.width !== 0) {
                frame.width += delta.width;
                if (leftEdge) {
                    frame.x -= delta.width;
                }
            }
            if (delta.height !== 0) {
                frame.height += delta.height;
                if (topEdge) {
                    frame.y -= delta.height;
                }
            }
            runOneOf(
                () => window.getActualFrameGeometry().set(frame),
                () => window.frameGeometry = frame,
            );
        }

        window.resize = false;
        window.interactiveMoveResizeFinished.fire();
    }

    public get currentDesktop() {
        return this._currentDesktop;
    }

    public set currentDesktop(currentDesktop: KwinDesktop) {
        this._currentDesktop = currentDesktop;
        this.currentDesktopChanged.fire();
    }

    public get activeWindow() {
        return this._activeWindow;
    }

    public set activeWindow(activeWindow: KwinClient|null) {
        if (activeWindow === this._activeWindow && Math.random() < 0.5) {
            // nothing to do, but let's still sometimes re-activate the same window
            return;
        }
        const oldActiveWindow = this._activeWindow;
        this._activeWindow = activeWindow;
        this.windowActivated.fire(activeWindow);
        if (activeWindow !== oldActiveWindow) {
            (oldActiveWindow as MockKwinClient|null)?.onActivationChanged();
            (activeWindow as MockKwinClient|null)?.onActivationChanged();
            this.commitClients();
        }
    }

    private commitClients() {
        const maxIterations = 1000;
        for (let i = 0; i < maxIterations; i++) {
            let committed = false;
            for (const client of this.windows) {
                if (client.commit()) {
                    committed = true;
                }
            }
            if (!committed) {
                return;
            }
        }
        Assert.assert(false, { message: "Clients keep getting reconfigured" });
    }
}
