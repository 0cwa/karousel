tests.register("Multiple display routing, moves, and removal", 1, () => {
    const config = getDefaultConfig();
    config.untileOnDrag = false;
    const { qtMock, workspaceMock, world } = init(config);
    const firstOutput = workspaceMock.activeScreen;
    const secondOutput: Output = { __brand: "Output" };
    const firstArea = new MockQmlRect(-900, 100, 900, 700);
    const secondArea = new MockQmlRect(0, -300, 1200, 900);
    workspaceMock.screens = [firstOutput, secondOutput];
    workspaceMock.outputAreas.set(firstOutput, firstArea);
    workspaceMock.outputAreas.set(secondOutput, secondArea);

    const firstClient = new MockKwinClient();
    const secondClient = new MockKwinClient();
    secondClient.output = secondOutput;
    workspaceMock.createWindows(firstClient, secondClient);

    const firstFrame = firstClient.getActualFrameGeometry();
    const secondFrame = secondClient.getActualFrameGeometry();
    Assert.assert(firstFrame.x < 0, { message: "first output should use its negative global offset" });
    Assert.assert(secondFrame.y < 0, { message: "second output should use its negative global offset" });
    Assert.assert(firstFrame.x < rectRight(firstArea));
    Assert.assert(secondFrame.x >= secondArea.x);

    workspaceMock.activeScreen = secondOutput;
    workspaceMock.activeWindow = firstClient;
    qtMock.fireShortcut("karousel-screen-switch");
    Assert.equal(firstClient.output, secondOutput);

    // A user drag crossing outputs must move the tiled window into the destination grid.
    secondClient.move = true;
    secondClient.interactiveMoveResizeStarted.fire();
    secondClient.output = firstOutput;
    const dragFrame = new MockQmlRect(-100, firstArea.y + 10, 100, 500);
    secondClient.frameGeometry = dragFrame;
    Assert.equalRects(secondClient.getActualFrameGeometry(), dragFrame);
    secondClient.move = false;
    secondClient.interactiveMoveResizeFinished.fire();
    Assert.assert(secondClient.getActualFrameGeometry().x < 0);

    // Removing an output migrates its tiled clients to a surviving output before its grid is discarded.
    firstClient.output = secondOutput;
    workspaceMock.activeScreen = firstOutput;
    workspaceMock.screens = [firstOutput];
    workspaceMock.screensChanged.fire();
    Assert.equal(firstClient.output, firstOutput);
    Assert.assert(firstClient.getActualFrameGeometry().x < 0);

    world.destroy();
});

tests.register("Multiple display pin reservation follows the output", 1, () => {
    const config = getDefaultConfig();
    const { workspaceMock, world } = init(config);
    const firstOutput = workspaceMock.activeScreen;
    const secondOutput: Output = { __brand: "Output" };
    workspaceMock.screens = [firstOutput, secondOutput];
    workspaceMock.outputAreas.set(secondOutput, new MockQmlRect(screen.width, 0, screen.width, screen.height));
    workspaceMock.screensChanged.fire();

    const [firstClient, pinned] = workspaceMock.createClients(2);
    const secondClient = new MockKwinClient();
    secondClient.output = secondOutput;
    workspaceMock.createWindows(secondClient);
    const secondBeforePin = secondClient.getFrameGeometryCopy();

    const leftHalfWidth = screen.width / 2;
    pinned.pin(new MockQmlRect(0, 0, leftHalfWidth, screen.height));
    Assert.assert(firstClient.getActualFrameGeometry().x >= leftHalfWidth);
    Assert.equalRects(secondClient.getActualFrameGeometry(), secondBeforePin);

    pinned.output = secondOutput;
    pinned.frameGeometry = new MockQmlRect(screen.width, 0, leftHalfWidth, screen.height);
    Assert.assert(firstClient.getActualFrameGeometry().x < leftHalfWidth, { message: "the source output should reclaim its pin space" });
    Assert.assert(secondClient.getActualFrameGeometry().x >= screen.width + leftHalfWidth);

    world.destroy();
});

tests.register("Multiple display removal respects KWin's surviving output", 1, () => {
    const config = getDefaultConfig();
    config.untileOnDrag = false;
    const { workspaceMock, world } = init(config);
    const activeOutput = workspaceMock.activeScreen;
    const removedOutput: Output = { __brand: "Output" };
    const chosenOutput: Output = { __brand: "Output" };
    const chosenOutputX = 2 * screen.width;
    workspaceMock.screens = [activeOutput, removedOutput, chosenOutput];
    workspaceMock.outputAreas.set(removedOutput, new MockQmlRect(screen.width, 0, screen.width, screen.height));
    workspaceMock.outputAreas.set(chosenOutput, new MockQmlRect(chosenOutputX, 0, screen.width, screen.height));
    workspaceMock.screensChanged.fire();

    const client = new MockKwinClient();
    client.output = removedOutput;
    workspaceMock.createWindows(client);
    client.move = true;
    client.interactiveMoveResizeStarted.fire();
    workspaceMock.screens = [activeOutput, chosenOutput];
    client.output = chosenOutput;
    workspaceMock.screensChanged.fire();
    client.move = false;
    client.interactiveMoveResizeFinished.fire();

    Assert.equal(client.output, chosenOutput);
    Assert.assert(client.getActualFrameGeometry().x >= chosenOutputX);
    world.destroy();
});

tests.register("Multiple display output events defer placement until KWin finishes", 1, () => {
    const config = getDefaultConfig();
    const { qtMock, workspaceMock, world } = init(config);
    qtMock.deferCalls = true;
    const firstOutput = workspaceMock.activeScreen;
    const secondOutput: Output = { __brand: "Output" };
    workspaceMock.screens = [firstOutput, secondOutput];
    workspaceMock.outputAreas.set(secondOutput, new MockQmlRect(screen.width, 0, screen.width, screen.height));
    workspaceMock.screensChanged.fire();

    const [first, second] = workspaceMock.createClients(2);
    const firstFrame = first.getFrameGeometryCopy();
    const secondFrame = second.getFrameGeometryCopy();
    first.output = secondOutput;
    Assert.equalRects(first.getActualFrameGeometry(), firstFrame);
    Assert.equalRects(second.getActualFrameGeometry(), secondFrame);

    second.output = secondOutput;
    workspaceMock.screensChanged.fire();
    Assert.assert(first.getActualFrameGeometry().x >= screen.width);
    Assert.assert(second.getActualFrameGeometry().x >= screen.width);
    qtMock.runDeferredCalls();

    // A native move can change output without a topology event.
    first.output = firstOutput;
    qtMock.runDeferredCalls();
    Assert.assert(first.getActualFrameGeometry().x < screen.width);
    Assert.equal(workspaceMock.activeWindow, second);

    first.output = secondOutput;
    world.destroy();
    qtMock.runDeferredCalls();
});

tests.register("Multiple display scrolling keeps overflow on its output", 1, () => {
    const config = getDefaultConfig();
    const { qtMock, workspaceMock, world } = init(config);
    const firstOutput = workspaceMock.activeScreen;
    const secondOutput: Output = { __brand: "Output" };
    const firstArea = new MockQmlRect(100, -100, screen.width, screen.height);
    const secondArea = new MockQmlRect(100 + screen.width, 200, screen.width, screen.height);
    workspaceMock.screens = [firstOutput, secondOutput];
    workspaceMock.outputAreas.set(firstOutput, firstArea);
    workspaceMock.outputAreas.set(secondOutput, secondArea);
    workspaceMock.inferOutputFromFrameGeometry = true;
    workspaceMock.screensChanged.fire();

    const clients = workspaceMock.createClientsWithWidths(700, 700, 700, 700, 700);
    const focused = workspaceMock.activeWindow;
    workspaceMock.currentDesktopForScreen = undefined; // Older KWin versions share the desktop across outputs.
    qtMock.fireShortcut("karousel-grid-scroll-end");

    for (const client of clients) {
        const frame = client.getActualFrameGeometry();
        Assert.equal(client.output, firstOutput, { message: "overflow positioning must not migrate a client to the adjacent output" });
        Assert.assert(frame.x >= firstArea.x && rectRight(frame) <= rectRight(firstArea), { message: "frames must stay inside their owning physical output" });
        Assert.assert(frame.y >= firstArea.y && rectBottom(frame) <= rectBottom(firstArea), { message: "frames must stay inside their owning physical output" });
    }
    Assert.equal(workspaceMock.activeWindow, focused, { message: "scrolling the grid must preserve focus" });

    world.destroy();
});

tests.register("Screen switch uses the output under the cursor", 1, () => {
    const config = getDefaultConfig();
    const { qtMock, workspaceMock, world } = init(config);
    const firstOutput = workspaceMock.activeScreen;
    const secondOutput: Output = { __brand: "Output" };
    workspaceMock.screens = [firstOutput, secondOutput];
    workspaceMock.outputAreas.set(firstOutput, new MockQmlRect(0, 0, screen.width, screen.height));
    workspaceMock.outputAreas.set(secondOutput, new MockQmlRect(screen.width, 0, screen.width, screen.height));
    workspaceMock.screensChanged.fire();
    const [client] = workspaceMock.createClients(1);
    workspaceMock.cursorPos = new MockQmlPoint(screen.width + 10, 10);
    workspaceMock.activeScreen = firstOutput;

    qtMock.fireShortcut("karousel-screen-switch");
    Assert.equal(client.output, secondOutput, { message: "screen switch must target the cursor output, not activeScreen" });

    workspaceMock.cursorPos = new MockQmlPoint(-10, -10);
    qtMock.fireShortcut("karousel-screen-switch");
    Assert.equal(client.output, secondOutput, { message: "screen switch must do nothing when the cursor is outside every output" });

    world.destroy();
});
