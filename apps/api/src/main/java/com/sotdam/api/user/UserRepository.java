package com.sotdam.api.user;

import java.util.Optional;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface UserRepository extends JpaRepository<User, Long> {
    Optional<User> findByEmailIgnoreCase(String email);

    @Query("""
        select u from User u
        where (:q is null or lower(u.email) like lower(concat('%', :q, '%')) or lower(u.displayName) like lower(concat('%', :q, '%')))
          and (:role is null or u.roles like concat('%', :role, '%'))
        order by u.id desc""")
    Page<User> search(String q, String role, Pageable pageable);
}
