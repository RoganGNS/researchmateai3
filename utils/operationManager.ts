// File: /utils/operationManager.ts
// ============================================================================
// Operation Manager - Concurrency Control for Canvas Operations
// ============================================================================

interface OperationController {
  signal: AbortSignal;
  abort: () => void;
}

class CanvasOperationManager {
  private locks = new Map<string, Promise<any>>();
  private controllers = new Map<string, AbortController>();

  async acquire<T>(
    key: string,
    operation: (signal?: AbortSignal) => Promise<T>
  ): Promise<T> {
    // Wait for any existing operation with the same key
    const existingLock = this.locks.get(key);
    if (existingLock) {
      try {
        await existingLock;
      } catch {
        // Ignore errors from previous operations
      }
    }

    // Create abort controller
    const controller = new AbortController();
    this.controllers.set(key, controller);

    // Create and store the new operation promise
    const operationPromise = operation(controller.signal)
      .finally(() => {
        this.locks.delete(key);
        this.controllers.delete(key);
      });

    this.locks.set(key, operationPromise);

    return operationPromise;
  }

  abort(key: string): void {
    const controller = this.controllers.get(key);
    if (controller) {
      controller.abort();
    }
  }

  abortAll(): void {
    this.controllers.forEach(controller => controller.abort());
    this.controllers.clear();
    this.locks.clear();
  }

  isLocked(key: string): boolean {
    return this.locks.has(key);
  }

  isAnyLocked(): boolean {
    return this.locks.size > 0;
  }
}

export const canvasOperationManager = new CanvasOperationManager();