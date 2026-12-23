export type ErrorCode = 'NOT_FOUND' | 'FORBIDDEN' | 'CONFLICT' | 'BAD_REQUEST';

/** An expected failure whose message is safe to show to the user. */
export class DomainError extends Error {
	constructor(
		public code: ErrorCode,
		message: string,
	) {
		super(message);
	}
}
