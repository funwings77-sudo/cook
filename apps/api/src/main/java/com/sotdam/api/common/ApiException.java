package com.sotdam.api.common;

import org.springframework.http.HttpStatus;

/** 클라이언트에 { code, message } 로 내려가는 업무 예외. */
public class ApiException extends RuntimeException {
    private final HttpStatus status;
    private final String code;

    public ApiException(HttpStatus status, String code, String message) {
        super(message);
        this.status = status;
        this.code = code;
    }

    public HttpStatus status() { return status; }
    public String code() { return code; }

    public static ApiException notFound(String what) { return new ApiException(HttpStatus.NOT_FOUND, "NOT_FOUND", what + "을(를) 찾을 수 없어요"); }
    public static ApiException forbidden(String msg) { return new ApiException(HttpStatus.FORBIDDEN, "FORBIDDEN", msg); }
    public static ApiException adultRequired() { return new ApiException(HttpStatus.FORBIDDEN, "ADULT_REQUIRED", "성인 확인 후 이용할 수 있어요"); }
    public static ApiException planRequired() { return new ApiException(HttpStatus.FORBIDDEN, "PLAN_REQUIRED", "구독하면 볼 수 있어요"); }
    public static ApiException conflict(String msg) { return new ApiException(HttpStatus.CONFLICT, "CONFLICT", msg); }
    public static ApiException invalid(String msg) { return new ApiException(HttpStatus.UNPROCESSABLE_CONTENT, "VALIDATION", msg); }
    public static ApiException limit(String msg) { return new ApiException(HttpStatus.TOO_MANY_REQUESTS, "LIMIT_REACHED", msg); }
    public static ApiException unauthorized() { return new ApiException(HttpStatus.UNAUTHORIZED, "UNAUTHORIZED", "로그인이 필요해요"); }
}
