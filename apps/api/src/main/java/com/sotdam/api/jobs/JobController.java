package com.sotdam.api.jobs;

import com.sotdam.api.security.CurrentUser;
import java.util.List;
import org.springframework.web.bind.annotation.*;

/** 채용: 공개 목록·상세(로그인 선택) · 지원 · 내 지원 · 사업자 스튜디오 · 마스터 목록 */
@RestController
@RequestMapping("/api/v1")
public class JobController {
    private final JobService jobs;

    public JobController(JobService jobs) { this.jobs = jobs; }

    @GetMapping("/jobs")
    public JobService.Page<JobService.JobView> list(@RequestParam(required = false) String q, @RequestParam(required = false) String region,
                                                    @RequestParam(required = false) String role, @RequestParam(required = false) String employment,
                                                    @RequestParam(defaultValue = "0") int page) {
        return jobs.list(q, region, role, employment, page, CurrentUser.idOptional().orElse(null));
    }

    @GetMapping("/jobs/{id}")
    public JobService.JobView get(@PathVariable long id) { return jobs.get(id, CurrentUser.idOptional().orElse(null)); }

    @PostMapping("/jobs/{id}/apply")
    public JobService.ApplicationView apply(@PathVariable long id, @RequestBody JobService.ApplyInput in) { return jobs.apply(id, CurrentUser.id(), in); }

    @GetMapping("/me/applications")
    public List<JobService.ApplicationView> myApplications() { return jobs.myApplications(CurrentUser.id()); }

    // ───── 스튜디오(사업자) ─────

    @GetMapping("/studio/hiring")
    public JobService.HiringStatus hiring() { return jobs.hiring(CurrentUser.id()); }

    @GetMapping("/studio/jobs")
    public List<JobService.JobView> studioJobs() { return jobs.studioJobs(CurrentUser.id()); }

    @GetMapping("/studio/jobs/{id}")
    public JobService.JobView studioJob(@PathVariable long id) {
        long uid = CurrentUser.id();
        return jobs.studioJobs(uid).stream().filter(j -> j.id() == id).findFirst()
                .orElseThrow(() -> com.sotdam.api.common.ApiException.notFound("공고"));
    }

    @PostMapping("/studio/jobs")
    public JobService.JobView create(@RequestBody JobService.JobInput in) { return jobs.save(CurrentUser.id(), null, in); }

    @PutMapping("/studio/jobs/{id}")
    public JobService.JobView update(@PathVariable long id, @RequestBody JobService.JobInput in) { return jobs.save(CurrentUser.id(), id, in); }

    @PostMapping("/studio/jobs/{id}/publish")
    public JobService.JobView publish(@PathVariable long id) { return jobs.publish(id, CurrentUser.id()); }

    @PostMapping("/studio/jobs/{id}/close")
    public JobService.JobView close(@PathVariable long id) { return jobs.close(id, CurrentUser.id()); }

    @GetMapping("/studio/jobs/{id}/applications")
    public List<JobService.ApplicationView> applications(@PathVariable long id) { return jobs.applicationsFor(id, CurrentUser.id()); }

    public record StatusBody(String status) {}

    @PostMapping("/studio/applications/{id}/status")
    public JobService.ApplicationView setStatus(@PathVariable long id, @RequestBody StatusBody b) { return jobs.setStatus(id, CurrentUser.id(), b.status()); }

    // ───── 마스터 ─────

    @GetMapping("/master/jobs")
    public List<JobService.JobView> master() { return jobs.master(); }
}
