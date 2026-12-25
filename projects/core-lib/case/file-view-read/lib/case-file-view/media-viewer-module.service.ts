import { createNgModule, EnvironmentInjector, Injectable, NgModuleRef, OnDestroy, Type } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class MediaViewerModuleService implements OnDestroy {
  private moduleRef?: NgModuleRef<unknown>;

  constructor(private readonly environmentInjector: EnvironmentInjector) {}

  public async loadMediaViewer(): Promise<{
    componentType: Type<unknown>;
    moduleType: Type<unknown>;
  }> {
    const { MediaViewerComponent, MediaViewerModule } = await import('@hmcts/media-viewer');
    return { componentType: MediaViewerComponent, moduleType: MediaViewerModule };
  }

  public getModuleRef(moduleType: Type<unknown>): NgModuleRef<unknown> {
    // Keep the viewer's NgRx feature registered while asynchronous work settles after navigation.
    return this.moduleRef ??= createNgModule(moduleType, this.environmentInjector);
  }

  public ngOnDestroy(): void {
    this.moduleRef?.destroy();
  }
}
