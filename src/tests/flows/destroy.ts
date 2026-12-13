tests.register("Destroy", 5, () => {
    const config = getDefaultConfig();
    const { qtMock, workspaceMock, world } = init(config);

    const [client0, client1, client2] = workspaceMock.createClientsWithWidths(600, 600, 600);
    world.do((clientManager, desktopManager) => {
        Assert.assert(clientManager.hasClient(client0));
        Assert.assert(clientManager.hasClient(client1));
        Assert.assert(clientManager.hasClient(client2));
    });
    workspaceMock.activeWindow = client1;
    Assert.notFullyVisible(client0.getActualFrameGeometry());
    Assert.fullyVisible(client1.getActualFrameGeometry());
    Assert.notFullyVisible(client2.getActualFrameGeometry());

    // client0 is expected to move onto the screen (left edge)
    const expectedFrame0 = client1.getActualFrameGeometry().clone();
    expectedFrame0.x = 0;

    // client1 is expected to stay put
    const expectedFrame1 = client1.getActualFrameGeometry().clone();

    // client2 is expected to move onto the screen (right edge)
    const expectedFrame2 = client2.getActualFrameGeometry().clone();
    expectedFrame2.x = screen.width - expectedFrame2.width;

    world.destroy();
    world.destroy();
    Assert.equalRects(client0.getActualFrameGeometry(), expectedFrame0);
    Assert.equalRects(client1.getActualFrameGeometry(), expectedFrame1);
    Assert.equalRects(client2.getActualFrameGeometry(), expectedFrame2);
});

tests.register("Destroy cancels resize work", 1, () => {
    const config = getDefaultConfig();
    const { qtMock, workspaceMock, world } = init(config);

    const resizeTimers = qtMock.getTimers(1000);
    Assert.equal(resizeTimers.length, 1);
    const resizeTimer = resizeTimers[0];

    let layoutChangedCalls = 0;
    world.do((clientManager, desktopManager) => {
        const desktop = desktopManager.getCurrentDesktop();
        Assert.assert(desktop !== undefined);
        if (desktop === undefined) {
            return;
        }

        const originalOnLayoutChanged = desktop.onLayoutChanged.bind(desktop);
        desktop.onLayoutChanged = () => {
            layoutChangedCalls++;
            originalOnLayoutChanged();
        };
    });

    world.onScreenResized();
    const layoutChangedCallsBeforeDestroy = layoutChangedCalls;
    const restartsBeforeDestroy = resizeTimer.restartCount;

    world.destroy();
    Assert.assert(resizeTimer.destroyed);

    // Workspace signals are disconnected as part of world teardown.
    workspaceMock.virtualScreenSizeChanged.fire();
    Assert.equal(resizeTimer.restartCount, restartsBeforeDestroy);

    // Synthetic late delivery only: MockQmlTimer does not model real QML timing.
    qtMock.fireTimerCallbacksAfterDestroy(1000);
    Assert.equal(layoutChangedCalls, layoutChangedCallsBeforeDestroy);
});

tests.register("Destroy client wrapper twice", 1, () => {
    const config = getDefaultConfig();
    const { workspaceMock, world } = init(config);

    const [client] = workspaceMock.createClients(100);
    const wrapperHolder: { value: ClientWrapper | null } = { value: null };
    world.doIfTiled(client, (clientManager, desktopManager, window) => {
        wrapperHolder.value = window.client;
    });
    Assert.assert(wrapperHolder.value !== null);
    if (wrapperHolder.value === null) {
        return;
    }
    const wrapper: ClientWrapper = wrapperHolder.value;

    workspaceMock.removeWindow(client);
    Assert.assert(!getClientManager(world).hasClient(client));
    wrapper.destroy(FocusPassing.Type.None);

    world.destroy();
});

tests.register("Destroy repeated transient cleanup preserves sibling", 1, () => {
    const config = getDefaultConfig();
    config.windowRules = '[{ "class": ".*", "tile": true }]';
    const { workspaceMock, world } = init(config);

    const parent = new MockKwinClient(new MockQmlRect(10, 20, 300, 200));
    const child0 = new MockKwinClient(new MockQmlRect(20, 30, 50, 50), parent);
    const child1 = new MockKwinClient(new MockQmlRect(30, 40, 60, 60), parent);
    workspaceMock.createWindows(parent, child0, child1);

    const wrapperHolders: {
        parent: ClientWrapper | null;
        child0: ClientWrapper | null;
        child1: ClientWrapper | null;
    } = {
        parent: null,
        child0: null,
        child1: null,
    };
    world.doIfTiled(parent, (clientManager, desktopManager, window) => {
        wrapperHolders.parent = window.client;
    });
    world.doIfTiled(child0, (clientManager, desktopManager, window) => {
        wrapperHolders.child0 = window.client;
        clientManager.floatClient(window.client);
    });
    world.doIfTiled(child1, (clientManager, desktopManager, window) => {
        wrapperHolders.child1 = window.client;
        clientManager.floatClient(window.client);
    });
    Assert.assert(wrapperHolders.parent !== null);
    Assert.assert(wrapperHolders.child0 !== null);
    Assert.assert(wrapperHolders.child1 !== null);
    if (wrapperHolders.parent === null || wrapperHolders.child0 === null || wrapperHolders.child1 === null) {
        return;
    }
    const parentWrapper: ClientWrapper = wrapperHolders.parent;
    const child0Wrapper: ClientWrapper = wrapperHolders.child0;
    const child1Wrapper: ClientWrapper = wrapperHolders.child1;

    let child0GeometryChanges = 0;
    let child1GeometryChanges = 0;
    child0.frameGeometryChanged.connect(() => child0GeometryChanges++);
    child1.frameGeometryChanged.connect(() => child1GeometryChanges++);

    child0Wrapper.destroy(FocusPassing.Type.None);
    child0Wrapper.destroy(FocusPassing.Type.None);
    parentWrapper.moveTransients(10, 0);

    Assert.equal(child0GeometryChanges, 0);
    Assert.equal(child1GeometryChanges, 1);

    // Clean up the parent before its remaining child to cover out-of-order teardown.
    parentWrapper.destroy(FocusPassing.Type.None);
    child1Wrapper.destroy(FocusPassing.Type.None);
    child1Wrapper.destroy(FocusPassing.Type.None);
    world.destroy();
});

tests.register("Destroy removes client before teardown re-entry", 1, () => {
    const config = getDefaultConfig();
    const { workspaceMock, world } = init(config);

    const [survivor, client] = workspaceMock.createClientsWithWidths(100, 100);
    let liveDuringDestruction: boolean | undefined;
    workspaceMock.windowActivated.connect((activeWindow) => {
        if (activeWindow !== survivor || liveDuringDestruction !== undefined) {
            return;
        }

        world.do((clientManager, desktopManager) => {
            liveDuringDestruction = clientManager.hasClient(client);
        });
    });

    workspaceMock.windowRemoved.fire(client);
    Assert.assert(liveDuringDestruction !== undefined);
    Assert.equal(liveDuringDestruction, false);
    world.destroy();
});

tests.register("Destroy handles rapid client churn", 1, () => {
    const config = getDefaultConfig();
    const { workspaceMock, world } = init(config);

    // Signal-level churn is kept deterministic here; MockWorkspace's full
    // add/remove helper intentionally randomizes KWin's state/signal order.
    for (let i = 0; i < 8; i++) {
        const client = new MockKwinClient(new MockQmlRect(20 + i * 10, 30, 120, 180));
        workspaceMock.windowAdded.fire(client);
        world.do((clientManager) => {
            Assert.assert(clientManager.hasClient(client));
        });
        Assert.assert(client.frameGeometryChanged.getListenerCount() > 0);

        workspaceMock.windowRemoved.fire(client);
        world.do((clientManager) => {
            Assert.assert(!clientManager.hasClient(client));
        });
        Assert.equal(client.frameGeometryChanged.getListenerCount(), 0);
    }

    world.destroy();
});

tests.register("Destroy ignores late queued window signals", 1, () => {
    const config = getDefaultConfig();
    const { workspaceMock, world } = init(config);
    const lateClient = new MockKwinClient(new MockQmlRect(40, 50, 120, 180));

    // Synthetic timing only: MockQSignal snapshots connected handlers and
    // returns an explicit delivery function; it does not run a Qt event loop.
    const deliverAdded = workspaceMock.windowAdded.queue(lateClient);
    const deliverRemoved = workspaceMock.windowRemoved.queue(lateClient);

    Assert.equal(lateClient.frameGeometryChanged.getListenerCount(), 0);
    world.destroy();

    deliverAdded();
    deliverRemoved();
    Assert.equal(lateClient.frameGeometryChanged.getListenerCount(), 0);
    Assert.equal(workspaceMock.windowAdded.getListenerCount(), 0);
});

tests.register("Destroy detaches modal transients when parent is removed", 1, () => {
    const config = getDefaultConfig();
    const { workspaceMock, world } = init(config);

    const parent = new MockKwinClient(new MockQmlRect(10, 20, 300, 200));
    const transient = new MockKwinClient(new MockQmlRect(20, 30, 80, 60), parent);
    const modal = new MockKwinClient(new MockQmlRect(30, 40, 90, 70), parent, true);
    workspaceMock.createWindows(parent, transient, modal);

    Assert.assert(transient.transient);
    Assert.assert(modal.transient);
    Assert.assert(modal.modal);

    let parentWindow: Window | null = null;
    world.doIfTiled(parent, (clientManager, desktopManager, window) => {
        parentWindow = window;
    });
    Assert.assert(parentWindow !== null);
    if (parentWindow === null) {
        return;
    }

    world.do((clientManager) => {
        Assert.assert(clientManager.hasClient(transient));
        Assert.assert(clientManager.hasClient(modal));
        Assert.assert(clientManager.findTiledWindow(transient) === parentWindow);
        Assert.assert(clientManager.findTiledWindow(modal) === parentWindow);
    });

    workspaceMock.removeWindow(parent);
    world.do((clientManager) => {
        Assert.assert(!clientManager.hasClient(parent));
        Assert.assert(clientManager.hasClient(transient));
        Assert.assert(clientManager.hasClient(modal));
        Assert.assert(clientManager.findTiledWindow(transient) === null);
        Assert.assert(clientManager.findTiledWindow(modal) === null);
    });

    workspaceMock.removeWindow(transient);
    workspaceMock.removeWindow(modal);
    world.destroy();
});

tests.register("Destroy ignores synthetic queued timer and client signal", 1, () => {
    const config = getDefaultConfig();
    const { qtMock, workspaceMock, world } = init(config);
    const client = new MockKwinClient(new MockQmlRect(40, 50, 120, 180));
    workspaceMock.windowAdded.fire(client);

    let layoutChangedCalls = 0;
    world.do((clientManager, desktopManager) => {
        const desktop = desktopManager.getCurrentDesktop();
        Assert.assert(desktop !== undefined);
        if (desktop === undefined) {
            return;
        }

        const originalOnLayoutChanged = desktop.onLayoutChanged.bind(desktop);
        desktop.onLayoutChanged = () => {
            layoutChangedCalls++;
            originalOnLayoutChanged();
        };
    });

    const deliverClientSignal = client.desktopsChanged.queue();
    world.onScreenResized();
    world.destroy();
    const layoutChangedCallsAfterDestroy = layoutChangedCalls;

    // Synthetic timing only: both deliveries are forced after teardown.
    qtMock.fireTimerCallbacksAfterDestroy(1000);
    deliverClientSignal();
    Assert.equal(layoutChangedCalls, layoutChangedCallsAfterDestroy);
    Assert.equal(client.desktopsChanged.getListenerCount(), 0);
});

tests.register("Destroy supports repeated reload-like world lifecycles", 1, () => {
    const config = getDefaultConfig();
    const { qtMock, workspaceMock, world: firstWorld } = init(config);
    const client = new MockKwinClient(new MockQmlRect(40, 50, 120, 180));
    workspaceMock.createWindows(client);

    let world = firstWorld;
    for (let generation = 0; generation < 4; generation++) {
        world.do((clientManager) => {
            Assert.assert(clientManager.hasClient(client));
        });
        Assert.equal(workspaceMock.windowAdded.getListenerCount(), 1);

        world.destroy();
        Assert.equal(workspaceMock.windowAdded.getListenerCount(), 0);
        Assert.equal(client.frameGeometryChanged.getListenerCount(), 0);
        for (const timer of qtMock.getTimers()) {
            Assert.assert(timer.destroyed);
        }

        if (generation < 3) {
            // Keep the mocked KWin window alive, as a reload would, and let
            // the next World discover it through addExistingClients().
            world = new World(config);
        }
    }
});

tests.register("Destroy ignores queued parent geometry with floating transient", 1, () => {
    const { workspaceMock, world } = init(getDefaultConfig());
    const parent = new MockKwinClient(new MockQmlRect(10, 20, 300, 200));
    const child = new MockKwinClient(new MockQmlRect(20, 30, 80, 60), parent);
    workspaceMock.createWindows(parent, child);

    // Force a stale geometry delta through the actual tiled-parent callback.
    const oldGeometry = parent.getActualFrameGeometry().clone();
    oldGeometry.x -= 10;
    const deliverGeometry = parent.frameGeometryChanged.queue(oldGeometry);
    world.destroy();
    const childGeometry = child.getActualFrameGeometry().clone();
    let changesAfterDestroy = 0;
    child.frameGeometryChanged.connect(() => changesAfterDestroy++);

    deliverGeometry();
    Assert.equal(changesAfterDestroy, 0);
    Assert.equalRects(child.getActualFrameGeometry(), childGeometry);
});

tests.register("Destroy cancels grouped signal timer", 1, () => {
    const { qtMock, workspaceMock, world } = init(getDefaultConfig());
    const [survivor, client] = workspaceMock.createClientsWithWidths(100, 100);

    const groupTimers = qtMock.getTimers(50);
    Assert.assert(groupTimers.length >= 1);

    // Queue a pending signal-group event without immediately firing its timer.
    mockQmlTimerEnabled = false;
    try {
        workspaceMock.windowRemoved.fire(client);
    } finally {
        mockQmlTimerEnabled = true;
    }

    world.destroy();
    for (const timer of groupTimers) {
        Assert.assert(timer.destroyed);
    }

    let activationsAfterDestroy = 0;
    workspaceMock.windowActivated.connect(() => activationsAfterDestroy++);
    workspaceMock.activeWindow = null;
    activationsAfterDestroy = 0;

    // Synthetic late timer delivery after teardown must not run the grouped handler.
    qtMock.fireTimerCallbacksAfterDestroy(50);
    Assert.equal(activationsAfterDestroy, 0);
    Assert.assert(workspaceMock.activeWindow !== survivor);
});

tests.register("Destroy continues disconnecting remaining signals after a deleted QObject", 1, () => {
    const manager = new SignalManager();
    const deletedSignal = new MockQSignal<[]>();
    const liveSignal = new MockQSignal<[]>();

    let liveCalls = 0;
    manager.connect(deletedSignal, () => {});
    manager.connect(liveSignal, () => liveCalls++);

    deletedSignal.disconnect = () => {
        throw new Error("Function.prototype.disconnect: cannot disconnect from deleted QObject");
    };

    manager.destroy();
    liveSignal.fire();
    Assert.equal(liveCalls, 0);
});
