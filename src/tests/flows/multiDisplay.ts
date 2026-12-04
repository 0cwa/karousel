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
    workspaceMock.moveWindowToOutput(secondClient, firstOutput, new MockQmlPoint(-100, 0));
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
