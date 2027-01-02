package com.sotdam.api.play;

import jakarta.persistence.LockModeType;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

public final class PuzzleRepos {
    private PuzzleRepos() {}

    public interface Puzzles extends JpaRepository<Puzzle, Long> {
        Optional<Puzzle> findByCode(String code);
        List<Puzzle> findByStatusOrderByIdAsc(String status);
    }

    public interface Plays extends JpaRepository<PuzzlePlay, Long> {
        // 두 번 빠르게 눌러도 한 줄씩 차례로
        @Lock(LockModeType.PESSIMISTIC_WRITE)
        @Query("select p from PuzzlePlay p where p.playDate = :d and p.userId = :uid")
        Optional<PuzzlePlay> lockUser(LocalDate d, long uid);

        @Lock(LockModeType.PESSIMISTIC_WRITE)
        @Query("select p from PuzzlePlay p where p.playDate = :d and p.guestKey = :key and p.userId is null")
        Optional<PuzzlePlay> lockGuest(LocalDate d, String key);

        Optional<PuzzlePlay> findByPlayDateAndUserId(LocalDate d, Long userId);
        Optional<PuzzlePlay> findByPlayDateAndGuestKeyAndUserIdIsNull(LocalDate d, String key);
        List<PuzzlePlay> findByGuestKeyAndUserIdIsNull(String key);

        @Query("select p.playDate from PuzzlePlay p where p.userId = :uid and p.state <> 'PLAYING' and p.late = false")
        List<LocalDate> finishedDays(long uid);

        @Query("select p.playDate from PuzzlePlay p where p.userId = :uid")
        List<LocalDate> playedDays(long uid);

        List<PuzzlePlay> findByUserIdAndPlayDateIn(Long userId, java.util.Collection<LocalDate> days);
        List<PuzzlePlay> findByGuestKeyAndUserIdIsNullAndPlayDateIn(String key, java.util.Collection<LocalDate> days);
        long countByUserIdAndLateTrueAndStartedAtGreaterThanEqual(Long userId, Instant from);
        long countByGuestKeyAndUserIdIsNullAndLateTrueAndStartedAtGreaterThanEqual(String key, Instant from);

        @Modifying
        @Query("delete from PuzzlePlay p where p.userId is null and p.startedAt < :before")
        int deleteGuestsBefore(Instant before);
    }
}
