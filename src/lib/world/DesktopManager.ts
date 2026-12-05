class DesktopManager {
    private readonly desktops: Map<Output, Map<string, Desktop>>;
    private kwinScreens: Set<Output>;
    private kwinActivities: Set<string>;
    private kwinDesktops: Set<KwinDesktop>;

    constructor(
        private readonly pinManager: PinManager,
        private readonly config: Desktop.Config,
        private readonly layoutConfig: LayoutConfig,
        private readonly focusPasser: FocusPassing.Passer,
        private readonly desktopFilter: DesktopFilter,
    ) {
        this.desktops = new Map();
        this.kwinScreens = new Set(Workspace.screens);
        this.kwinActivities = new Set(Workspace.activities);
        this.kwinDesktops = new Set(Workspace.desktops);
    }

    public getDesktop(screen: Output, activity: string, kwinDesktop: KwinDesktop) {
        if (!this.desktopFilter.shouldWorkOnDesktop(kwinDesktop)) {
            return undefined;
        }
        let screenDesktops = this.desktops.get(screen);
        if (screenDesktops === undefined) {
            screenDesktops = new Map();
            this.desktops.set(screen, screenDesktops);
        }
        const key = DesktopManager.getDesktopKey(activity, kwinDesktop);
        const existing = screenDesktops.get(key);
        if (existing !== undefined) {
            return existing;
        }
        const desktop = new Desktop(screen, kwinDesktop, this.pinManager, this.config, this.layoutConfig, this.focusPasser);
        screenDesktops.set(key, desktop);
        return desktop;
    }

    public getCurrentDesktop() {
        const output = Workspace.activeWindow?.output ?? Workspace.activeScreen;
        const desktop = Workspace.currentDesktopForScreen?.(output) ?? Workspace.currentDesktop;
        return this.getDesktop(output, Workspace.currentActivity, desktop);
    }

    public getDesktopInCurrentActivity(kwinDesktop: KwinDesktop) {
        const output = Workspace.activeWindow?.output ?? Workspace.activeScreen;
        return this.getDesktop(output, Workspace.currentActivity, kwinDesktop);
    }

    public getDesktopForClient(kwinClient: KwinClient) {
        if (kwinClient.activities.length !== 1 || kwinClient.desktops.length !== 1) {
            return undefined;
        }
        return this.getDesktop(kwinClient.output, kwinClient.activities[0], kwinClient.desktops[0]);
    }

    private static getDesktopKey(activity: string, kwinDesktop: KwinDesktop) {
        return activity + "|" + kwinDesktop.id;
    }

    public updateScreens() {
        const newScreens = new Set(Workspace.screens);
        for (const screen of this.kwinScreens) {
            if (!newScreens.has(screen)) {
                this.destroyScreen(screen);
            }
        }
        this.kwinScreens = newScreens;
    }

    private destroyScreen(screen: Output) {
        const desktops = this.desktops.get(screen);
        if (desktops !== undefined) {
            for (const desktop of desktops.values()) {
                desktop.destroy();
            }
            this.desktops.delete(screen);
        }
    }

    public updateActivities() {
        const newActivities = new Set(Workspace.activities);
        for (const activity of this.kwinActivities) {
            if (!newActivities.has(activity)) {
                for (const screen of this.desktops.keys()) {
                    this.destroyDesktop(screen, activity, this.kwinDesktops);
                }
            }
        }
        this.kwinActivities = newActivities;
    }

    public updateDesktops() {
        const newDesktops = new Set(Workspace.desktops);
        for (const desktop of this.kwinDesktops) {
            if (!newDesktops.has(desktop)) {
                for (const screen of this.desktops.keys()) {
                    this.destroyDesktop(screen, undefined, [desktop]);
                }
            }
        }
        this.kwinDesktops = newDesktops;
    }

    private destroyDesktop(screen: Output, activity: string|undefined, kwinDesktops: Iterable<KwinDesktop>) {
        const screenDesktops = this.desktops.get(screen);
        if (screenDesktops === undefined) {
            return;
        }
        for (const kwinDesktop of kwinDesktops) {
            if (activity !== undefined) {
                this.destroyOneDesktop(screenDesktops, activity, kwinDesktop);
            } else {
                for (const existingActivity of this.kwinActivities) {
                    this.destroyOneDesktop(screenDesktops, existingActivity, kwinDesktop);
                }
            }
        }
    }

    private destroyOneDesktop(desktops: Map<string, Desktop>, activity: string, kwinDesktop: KwinDesktop) {
        const key = DesktopManager.getDesktopKey(activity, kwinDesktop);
        const desktop = desktops.get(key);
        if (desktop !== undefined) {
            desktop.destroy();
            desktops.delete(key);
        }
    }

    public destroy() {
        for (const desktops of this.desktops.values()) {
            for (const desktop of desktops.values()) {
                desktop.destroy();
            }
        }
    }

    public *getAllDesktops() {
        for (const desktops of this.desktops.values()) {
            yield* desktops.values();
        }
    }

    public getDesktopsForClient(kwinClient: KwinClient) {
        return this.getDesktops([kwinClient.output], kwinClient.activities, kwinClient.desktops);
    }

    // Empty arrays mean all.
    public *getDesktops(screens: Output[], activities: string[], kwinDesktops: KwinDesktop[]) {
        const matchedScreens = screens.length > 0 ? screens : this.kwinScreens;
        const matchedActivities = activities.length > 0 ? activities : this.kwinActivities;
        const matchedDesktops = kwinDesktops.length > 0 ? kwinDesktops : this.kwinDesktops;
        for (const screen of matchedScreens) {
            for (const activity of matchedActivities) {
                for (const kwinDesktop of matchedDesktops) {
                    const desktop = this.desktops.get(screen)?.get(DesktopManager.getDesktopKey(activity, kwinDesktop));
                    if (desktop !== undefined) {
                        yield desktop;
                    }
                }
            }
        }
    }
}
