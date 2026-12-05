package com.sotdam.api.payment;

import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class PaymentConfig {
    @Bean
    PgGateway pgGateway(@Value("${sotdam.pg.toss-client-key:}") String clientKey, @Value("${sotdam.pg.toss-secret-key:}") String secretKey,
                        @Value("${sotdam.pg.toss-api-url}") String api) {
        if (secretKey.isBlank() || clientKey.isBlank()) {
            LoggerFactory.getLogger(PaymentConfig.class).warn("토스페이먼츠 키가 없어 DEV 결제(실제 청구 없음)로 동작해요");
            return new DevGateway();
        }
        return new TossGateway(clientKey, secretKey, api);
    }
}
