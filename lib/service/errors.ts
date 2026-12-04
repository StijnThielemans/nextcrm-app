export class ServiceError extends Error {
  constructor(public code: string) {
    super(code);
    this.name = "ServiceError";
  }
}
