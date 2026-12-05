package com.sotdam.api.commerce;

import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public final class CommerceRepos {
    private CommerceRepos() {}

    public interface Products extends JpaRepository<Product, Long> {
        List<Product> findByActiveTrueOrderByIdDesc();
        List<Product> findBySellerIdOrderByIdDesc(Long sellerId);
        @Query("select p from Product p where p.active = true and p.recipeIds like concat('%|', :recipeId, '|%')")
        List<Product> forRecipe(String recipeId);
    }

    public interface Orders extends JpaRepository<ShopOrder, Long> {
        List<ShopOrder> findBySellerIdOrderByIdDesc(Long sellerId);
        List<ShopOrder> findByYm(String ym);
        List<ShopOrder> findByPaymentOrderNo(String paymentOrderNo);
        List<ShopOrder> findTop50ByBuyerIdOrderByIdDesc(Long buyerId);
    }
}
