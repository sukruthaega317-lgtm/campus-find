package com.campusfind.controller;

import com.campusfind.model.*;
import com.campusfind.repository.*;
import com.campusfind.service.MatchingService;
import com.campusfind.service.MatchingService.MatchResult;
import java.io.IOException;
import java.nio.file.*;
import java.security.SecureRandom;
import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.*;
import java.util.regex.Pattern;
import org.bson.Document;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.Resource;
import org.springframework.core.io.UrlResource;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.http.*;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api")
public class CampusFindController {

  private static final Pattern SAFE_FILE = Pattern.compile("^[a-zA-Z0-9_-]+\\.(jpg|png|webp)$");
  private static final Set<String> CATEGORIES = Set.of(
      "ID Card", "Books", "Electronics", "Wallet", "Bags", "Keys", "Other"
  );
  private static final Set<String> STATUSES = Set.of(
      "Lost", "Found", "Possible Match", "Returned"
  );

  private final StudentRepository students;
  private final ItemRepository items;
  private final MessageRepository messages;
  private final ClaimRepository claims;
  private final SessionRepository sessions;
  private final MatchingService matching;
  private final MongoTemplate mongoTemplate;
  private final BCryptPasswordEncoder encoder = new BCryptPasswordEncoder();
  private final SecureRandom random = new SecureRandom();

  @Value("${campusfind.upload-dir:uploads}")
  private String uploadDir;

  @Value("${campusfind.admin-passcode:}")
  private String adminPasscode;

  public CampusFindController(
      StudentRepository students,
      ItemRepository items,
      MessageRepository messages,
      ClaimRepository claims,
      SessionRepository sessions,
      MatchingService matching,
      MongoTemplate mongoTemplate) {
    this.students = students;
    this.items = items;
    this.messages = messages;
    this.claims = claims;
    this.sessions = sessions;
    this.matching = matching;
    this.mongoTemplate = mongoTemplate;
  }

  private String genId(String prefix) {
    byte[] b = new byte[6];
    random.nextBytes(b);
    return prefix + "_" + HexFormat.of().formatHex(b);
  }

  private String createSession(Student user) {
    byte[] b = new byte[32];
    random.nextBytes(b);
    Session s = new Session();
    s.token = HexFormat.of().formatHex(b);
    s.userId = user.id;
    s.role = user.role;
    s.expiresAt = Instant.now().plus(7, ChronoUnit.DAYS);
    sessions.save(s);
    return s.token;
  }

  private Optional<Student> resolveUser(String authHeader) {
    if (authHeader == null || !authHeader.startsWith("Bearer ")) return Optional.empty();
    String token = authHeader.substring(7).trim();
    Optional<Session> s = sessions.findById(token);
    if (s.isEmpty() || s.get().expiresAt.isBefore(Instant.now())) return Optional.empty();
    return students.findById(s.get().userId).filter(u -> u.active);
  }

  private void syncStatuses() {
    List<Item> all = items.findAll();
    Map<String, List<MatchResult>> matchMap = matching.computeAll(all);
    for (Item item : all) {
      if ("Returned".equals(item.status)) continue;
      boolean hasMatch = !matchMap.getOrDefault(item.id, List.of()).isEmpty();
      String target = hasMatch ? "Possible Match" : ("lost".equals(item.type) ? "Lost" : "Found");
      if (!target.equals(item.status)) {
        item.status = target;
        items.save(item);
      }
    }
  }

  private Map<String, Object> publicUser(Student s) {
    return Map.of(
        "userId", s.id,
        "studentId", s.studentId,
        "fullName", s.fullName,
        "email", s.email,
        "department", s.department,
        "role", s.role
    );
  }

  private Map<String, Object> itemDto(Item item, Map<String, Student> studentMap, Map<String, List<MatchResult>> matchMap) {
    Student rep = studentMap.get(item.reporterId);
    Map<String, Object> reporter = Map.of(
        "id", item.reporterId,
        "fullName", rep != null ? rep.fullName : "Campus Student",
        "department", rep != null ? rep.department : "Student Body"
    );
    int matchCount = "Returned".equals(item.status) ? 0 : matchMap.getOrDefault(item.id, List.of()).size();
    Map<String, Object> out = new LinkedHashMap<>();
    out.put("id", item.id);
    out.put("reporterId", item.reporterId);
    out.put("reporter", reporter);
    out.put("type", item.type);
    out.put("title", item.title);
    out.put("category", item.category);
    out.put("description", item.description);
    out.put("location", item.location);
    out.put("eventDate", item.eventDate.toString());
    out.put("imagePath", item.imagePath == null ? "" : item.imagePath);
    out.put("status", item.status);
    out.put("possibleMatchCount", matchCount);
    out.put("createdAt", item.createdAt.toString());
    return out;
  }

  private Map<String, Student> studentMap() {
    Map<String, Student> map = new HashMap<>();
    for (Student s : students.findAll()) map.put(s.id, s);
    return map;
  }

  // ---------- Health ----------
  @GetMapping("/health")
  public ResponseEntity<Map<String, String>> health() {
    try {
      mongoTemplate.executeCommand(new Document("ping", 1));
      return ResponseEntity.ok(Map.of("status", "ok", "database", "mongodb"));
    } catch (Exception ex) {
      return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE)
          .body(Map.of("status", "degraded", "database", "unreachable"));
    }
  }

  // ---------- Auth ----------
  @PostMapping("/auth/register")
  public ResponseEntity<?> register(@RequestBody Map<String, String> body) {
    String fullName = Optional.ofNullable(body.get("fullName")).orElse("").trim();
    String studentId = Optional.ofNullable(body.get("studentId")).orElse("").trim().toUpperCase();
    String email = Optional.ofNullable(body.get("email")).orElse("").trim().toLowerCase();
    String department = Optional.ofNullable(body.get("department")).orElse("General Studies").trim();
    String password = Optional.ofNullable(body.get("password")).orElse("");
    String confirm = Optional.ofNullable(body.get("confirmPassword")).orElse("");

    if (fullName.length() < 2) return ResponseEntity.badRequest().body(Map.of("error", "Enter your full name."));
    if (!studentId.matches("^[A-Z0-9-]{4,24}$")) {
      return ResponseEntity.badRequest().body(Map.of("error", "Student ID must be 4-24 letters, numbers, or hyphens."));
    }
    if (!email.matches("^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$")) {
      return ResponseEntity.badRequest().body(Map.of("error", "Enter a valid college email."));
    }
    if (password.length() < 8 || password.length() > 128) {
      return ResponseEntity.badRequest().body(Map.of("error", "Password must be between 8 and 128 characters."));
    }
    if (!password.equals(confirm)) return ResponseEntity.badRequest().body(Map.of("error", "Passwords do not match."));
    if (students.existsByEmailIgnoreCase(email)) {
      return ResponseEntity.status(409).body(Map.of("error", "An account with this college email already exists."));
    }
    if (students.existsByStudentIdIgnoreCase(studentId)) {
      return ResponseEntity.status(409).body(Map.of("error", "An account with this Student ID is already registered."));
    }

    Student s = new Student();
    s.id = genId("stu");
    s.studentId = studentId;
    s.fullName = fullName;
    s.email = email;
    s.department = department.isEmpty() ? "General Studies" : department;
    s.passwordHash = encoder.encode(password);
    s.role = "student";
    s.active = true;
    try {
      students.save(s);
    } catch (DuplicateKeyException ex) {
      return ResponseEntity.status(409).body(Map.of("error", "Email or Student ID is already registered."));
    }

    return ResponseEntity.status(201).body(Map.of(
        "ok", true,
        "message", "Account created successfully! Please sign in with your college email or Student ID.",
        "user", publicUser(s)
    ));
  }

  @PostMapping("/auth/login")
  public ResponseEntity<?> login(@RequestBody Map<String, String> body) {
    String identifier = Optional.ofNullable(body.get("identifier")).orElse("").trim();
    String password = Optional.ofNullable(body.get("password")).orElse("");
    if (identifier.isEmpty() || password.isEmpty()) {
      return ResponseEntity.badRequest().body(Map.of("error", "Enter email/ID and password."));
    }
    Optional<Student> user = students.findByEmailIgnoreCase(identifier)
        .or(() -> students.findByStudentIdIgnoreCase(identifier));
    if (user.isEmpty() || !encoder.matches(password, user.get().passwordHash)) {
      return ResponseEntity.status(401).body(Map.of("error", "Invalid credentials."));
    }
    if (!user.get().active) {
      return ResponseEntity.status(403).body(Map.of("error", "Account has been suspended."));
    }
    return ResponseEntity.ok(Map.of("token", createSession(user.get()), "user", publicUser(user.get())));
  }

  @GetMapping("/auth/me")
  public ResponseEntity<?> me(@RequestHeader(value = "Authorization", required = false) String auth) {
    Optional<Student> user = resolveUser(auth);
    if (user.isEmpty()) return ResponseEntity.status(401).body(Map.of("error", "Please sign in to continue."));
    return ResponseEntity.ok(Map.of("user", publicUser(user.get())));
  }

  @PostMapping("/auth/forgot-password")
  public ResponseEntity<?> forgotPassword(@RequestBody Map<String, String> body) {
    String email = Optional.ofNullable(body.get("email")).orElse("").trim();
    if (!email.matches("^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$")) {
      return ResponseEntity.badRequest().body(Map.of("error", "Please enter a valid college email address."));
    }
    return ResponseEntity.ok(Map.of(
        "message", "If an account matches that email, contact the Student Affairs Desk with your college ID to reset your password."
    ));
  }

  @PostMapping("/auth/admin-login")
  public ResponseEntity<?> adminLogin(@RequestBody Map<String, String> body) {
    String password = Optional.ofNullable(body.get("password")).orElse("");
    if (adminPasscode == null || adminPasscode.isBlank()) {
      return ResponseEntity.status(400).body(Map.of("error", "Set ADMIN_PASSCODE environment variable on the server."));
    }
    if (!MessageDigestEquals(password, adminPasscode)) {
      return ResponseEntity.status(401).body(Map.of("error", "Invalid admin password."));
    }
    Student admin = students.findByEmailIgnoreCase("admin@campus.edu").orElseGet(() -> {
      Student a = new Student();
      a.id = "admin_system";
      a.studentId = "ADMIN";
      a.fullName = "CampusFind Administrator";
      a.email = "admin@campus.edu";
      a.department = "Administration";
      a.passwordHash = encoder.encode(adminPasscode);
      a.role = "admin";
      a.active = true;
      return students.save(a);
    });
    return ResponseEntity.ok(Map.of("token", createSession(admin), "user", publicUser(admin)));
  }

  private boolean MessageDigestEquals(String a, String b) {
    return java.security.MessageDigest.isEqual(
        a.getBytes(java.nio.charset.StandardCharsets.UTF_8),
        b.getBytes(java.nio.charset.StandardCharsets.UTF_8));
  }

  @PostMapping("/auth/logout")
  public Map<String, Boolean> logout(@RequestHeader(value = "Authorization", required = false) String auth) {
    if (auth != null && auth.startsWith("Bearer ")) {
      sessions.deleteById(auth.substring(7).trim());
    }
    return Map.of("ok", true);
  }

  // ---------- Image Upload & Serving ----------
  @PostMapping("/uploads")
  public ResponseEntity<?> upload(@RequestHeader(value = "Authorization", required = false) String auth,
                                  @RequestBody Map<String, String> body) throws IOException {
    if (resolveUser(auth).isEmpty()) return ResponseEntity.status(401).body(Map.of("error", "Sign in required."));
    String dataUrl = Optional.ofNullable(body.get("dataUrl")).orElse("");
    String ext;
    if (dataUrl.startsWith("data:image/jpeg;base64,") || dataUrl.startsWith("data:image/jpg;base64,")) {
      ext = "jpg";
    } else if (dataUrl.startsWith("data:image/png;base64,")) {
      ext = "png";
    } else if (dataUrl.startsWith("data:image/webp;base64,")) {
      ext = "webp";
    } else {
      return ResponseEntity.badRequest().body(Map.of("error", "Only JPEG, PNG, and WebP images are allowed."));
    }
    String[] split = dataUrl.split(",", 2);
    if (split.length != 2) return ResponseEntity.badRequest().body(Map.of("error", "Malformed image data."));
    byte[] bytes = Base64.getDecoder().decode(split[1]);
    if (bytes.length == 0 || bytes.length > 4 * 1024 * 1024) {
      return ResponseEntity.badRequest().body(Map.of("error", "Image must be under 4 MB."));
    }
    Path root = Paths.get(uploadDir).toAbsolutePath().normalize();
    Files.createDirectories(root);
    String name = genId("cf") + "." + ext;
    Path target = root.resolve(name).normalize();
    if (!target.startsWith(root)) return ResponseEntity.status(403).body(Map.of("error", "Invalid upload path."));
    Files.write(target, bytes);
    return ResponseEntity.status(201).body(Map.of("path", "/api/uploads/" + name));
  }

  @GetMapping("/uploads/{filename}")
  public ResponseEntity<Resource> serveUpload(@PathVariable String filename) throws IOException {
    String safe = Paths.get(filename).getFileName().toString();
    if (!SAFE_FILE.matcher(safe).matches()) return ResponseEntity.badRequest().build();
    Path root = Paths.get(uploadDir).toAbsolutePath().normalize();
    Path target = root.resolve(safe).normalize();
    if (!target.startsWith(root) || !Files.exists(target)) return ResponseEntity.notFound().build();
    MediaType type = safe.endsWith(".png") ? MediaType.IMAGE_PNG
        : (safe.endsWith(".webp") ? MediaType.parseMediaType("image/webp") : MediaType.IMAGE_JPEG);
    return ResponseEntity.ok()
        .contentType(type)
        .header("X-Content-Type-Options", "nosniff")
        .body(new UrlResource(target.toUri()));
  }

  // ---------- Dashboard & Items ----------
  @GetMapping("/dashboard")
  public ResponseEntity<?> dashboard(@RequestHeader(value = "Authorization", required = false) String auth) {
    Optional<Student> meOpt = resolveUser(auth);
    if (meOpt.isEmpty()) return ResponseEntity.status(401).body(Map.of("error", "Sign in required."));
    syncStatuses();
    List<Item> all = items.findAllByOrderByCreatedAtDesc();
    Map<String, Student> sMap = studentMap();
    Map<String, List<MatchResult>> mMap = matching.computeAll(all);
    long lost = all.stream().filter(i -> "lost".equals(i.type) && !"Returned".equals(i.status)).count();
    long found = all.stream().filter(i -> "found".equals(i.type) && !"Returned".equals(i.status)).count();
    long matched = all.stream().filter(i -> "Possible Match".equals(i.status)).count();
    long returned = all.stream().filter(i -> "Returned".equals(i.status)).count();
    long unread = messages.countByRecipientIdAndReadFalse(meOpt.get().id);

    List<Map<String, Object>> recent = all.stream().limit(6).map(i -> itemDto(i, sMap, mMap)).toList();
    return ResponseEntity.ok(Map.of(
        "stats", Map.of("totalLost", lost, "totalFound", found, "possibleMatches", matched,
            "returnedItems", returned, "unreadMessages", unread),
        "recentItems", recent
    ));
  }

  @GetMapping("/items")
  public ResponseEntity<?> listItems(@RequestHeader(value = "Authorization", required = false) String auth,
                                     @RequestParam(required = false) String q,
                                     @RequestParam(required = false) String category,
                                     @RequestParam(required = false) String location,
                                     @RequestParam(required = false) String status,
                                     @RequestParam(required = false) String type,
                                     @RequestParam(required = false) Boolean mine) {
    Optional<Student> meOpt = resolveUser(auth);
    if (meOpt.isEmpty()) return ResponseEntity.status(401).body(Map.of("error", "Sign in required."));
    syncStatuses();
    List<Item> all = items.findAllByOrderByCreatedAtDesc();
    Map<String, Student> sMap = studentMap();
    Map<String, List<MatchResult>> mMap = matching.computeAll(all);
    String ql = q == null ? "" : q.trim().toLowerCase();

    List<Map<String, Object>> filtered = all.stream()
        .filter(i -> !Boolean.TRUE.equals(mine) || i.reporterId.equals(meOpt.get().id))
        .filter(i -> type == null || type.isBlank() || "all".equals(type) || i.type.equalsIgnoreCase(type))
        .filter(i -> category == null || category.isBlank() || "All".equals(category) || i.category.equalsIgnoreCase(category))
        .filter(i -> location == null || location.isBlank() || "All".equals(location) || i.location.toLowerCase().contains(location.toLowerCase()))
        .filter(i -> status == null || status.isBlank() || "All".equals(status) || i.status.equalsIgnoreCase(status))
        .filter(i -> ql.isEmpty() || i.title.toLowerCase().contains(ql) || i.description.toLowerCase().contains(ql) || i.location.toLowerCase().contains(ql))
        .map(i -> itemDto(i, sMap, mMap))
        .toList();

    return ResponseEntity.ok(Map.of("items", filtered));
  }

  @PostMapping("/items")
  public ResponseEntity<?> createItem(@RequestHeader(value = "Authorization", required = false) String auth,
                                      @RequestBody Map<String, String> body) {
    Optional<Student> meOpt = resolveUser(auth);
    if (meOpt.isEmpty()) return ResponseEntity.status(401).body(Map.of("error", "Sign in required."));
    String type = "found".equals(body.get("type")) ? "found" : "lost";
    String title = Optional.ofNullable(body.get("title")).orElse("").trim();
    String category = Optional.ofNullable(body.get("category")).orElse("").trim();
    String description = Optional.ofNullable(body.get("description")).orElse("").trim();
    String location = Optional.ofNullable(body.get("location")).orElse("").trim();
    String eventDate = Optional.ofNullable(body.get("eventDate")).orElse("").trim();
    String imagePath = Optional.ofNullable(body.get("imagePath")).orElse("").trim();

    if (title.length() < 3 || !CATEGORIES.contains(category) || description.length() < 8 || location.length() < 2) {
      return ResponseEntity.badRequest().body(Map.of("error", "Please fill out all required item fields."));
    }
    if (!imagePath.isEmpty() && !imagePath.startsWith("/api/uploads/")) {
      return ResponseEntity.badRequest().body(Map.of("error", "Invalid image path."));
    }
    LocalDate parsedDate;
    try {
      parsedDate = LocalDate.parse(eventDate);
    } catch (java.time.format.DateTimeParseException ex) {
      return ResponseEntity.badRequest().body(Map.of("error", "Enter a valid date (YYYY-MM-DD)."));
    }

    Item item = new Item();
    item.id = genId("itm");
    item.reporterId = meOpt.get().id;
    item.type = type;
    item.title = title;
    item.category = category;
    item.description = description;
    item.location = location;
    item.eventDate = parsedDate;
    item.imagePath = imagePath;
    item.status = "lost".equals(type) ? "Lost" : "Found";
    items.save(item);
    syncStatuses();

    Item saved = items.findById(item.id).orElse(item);
    Map<String, Student> sMap = studentMap();
    Map<String, List<MatchResult>> mMap = matching.computeAll(items.findAll());
    return ResponseEntity.status(201).body(Map.of("item", itemDto(saved, sMap, mMap)));
  }

  @GetMapping("/items/{id}")
  public ResponseEntity<?> itemDetail(@RequestHeader(value = "Authorization", required = false) String auth,
                                      @PathVariable String id) {
    Optional<Student> meOpt = resolveUser(auth);
    if (meOpt.isEmpty()) return ResponseEntity.status(401).body(Map.of("error", "Sign in required."));
    Optional<Item> opt = items.findById(id);
    if (opt.isEmpty()) return ResponseEntity.status(404).body(Map.of("error", "Report not found."));
    Item item = opt.get();
    List<Item> all = items.findAll();
    Map<String, Student> sMap = studentMap();
    Map<String, List<MatchResult>> mMap = matching.computeAll(all);
    Map<String, Item> byId = new HashMap<>();
    for (Item i : all) byId.put(i.id, i);

    List<Map<String, Object>> possibleMatches = new ArrayList<>();
    for (MatchResult mr : mMap.getOrDefault(item.id, List.of())) {
      Item matched = byId.get(mr.matchedItemId());
      if (matched == null) continue;
      possibleMatches.add(Map.of(
          "matchedItemId", mr.matchedItemId(),
          "score", mr.score(),
          "reasons", mr.reasons(),
          "matchedItem", itemDto(matched, sMap, mMap)
      ));
    }
    return ResponseEntity.ok(Map.of(
        "item", itemDto(item, sMap, mMap),
        "possibleMatches", possibleMatches,
        "canManage", "admin".equals(meOpt.get().role) || meOpt.get().id.equals(item.reporterId)
    ));
  }

  @DeleteMapping("/items/{id}")
  public ResponseEntity<?> deleteItem(@RequestHeader(value = "Authorization", required = false) String auth,
                                      @PathVariable String id) {
    Optional<Student> meOpt = resolveUser(auth);
    if (meOpt.isEmpty()) return ResponseEntity.status(401).body(Map.of("error", "Sign in required."));
    Optional<Item> opt = items.findById(id);
    if (opt.isEmpty()) return ResponseEntity.notFound().build();
    if (!"admin".equals(meOpt.get().role) && !opt.get().reporterId.equals(meOpt.get().id)) {
      return ResponseEntity.status(403).body(Map.of("error", "Not allowed to delete this report."));
    }
    messages.deleteByItemId(id);
    claims.deleteByItemId(id);
    items.deleteById(id);
    syncStatuses();
    return ResponseEntity.ok(Map.of("ok", true));
  }

  // ---------- Two-Way Chatbox ----------
  @PostMapping("/items/{id}/messages")
  public ResponseEntity<?> sendMessage(@RequestHeader(value = "Authorization", required = false) String auth,
                                       @PathVariable String id,
                                       @RequestBody Map<String, String> body) {
    Optional<Student> meOpt = resolveUser(auth);
    if (meOpt.isEmpty()) return ResponseEntity.status(401).body(Map.of("error", "Sign in required."));
    Optional<Item> opt = items.findById(id);
    if (opt.isEmpty()) return ResponseEntity.status(404).body(Map.of("error", "Report not found."));
    Item item = opt.get();
    Student me = meOpt.get();
    String text = Optional.ofNullable(body.get("body")).orElse("").trim();
    if (text.isEmpty()) return ResponseEntity.badRequest().body(Map.of("error", "Message cannot be empty."));

    String recipientId;
    if (me.id.equals(item.reporterId)) {
      recipientId = Optional.ofNullable(body.get("recipientId")).orElse("").trim();
      if (recipientId.isEmpty() || recipientId.equals(me.id)) {
        return ResponseEntity.badRequest().body(Map.of("error", "Select a valid conversation partner."));
      }
      final String target = recipientId;
      boolean hasThread = messages.findByItemIdOrderByCreatedAtAsc(id).stream().anyMatch(m ->
          (m.senderId.equals(target) && m.recipientId.equals(me.id))
              || (m.senderId.equals(me.id) && m.recipientId.equals(target)));
      boolean hasClaim = claims.findByItemIdOrderByCreatedAtDesc(id).stream()
          .anyMatch(c -> c.claimantId.equals(target));
      if (!hasThread && !hasClaim) {
        return ResponseEntity.status(403).body(Map.of("error", "You can only reply to students who messaged or claimed this report."));
      }
    } else {
      recipientId = item.reporterId;
      if (recipientId.equals(me.id)) {
        return ResponseEntity.badRequest().body(Map.of("error", "Invalid recipient."));
      }
    }

    Message m = new Message();
    m.id = genId("msg");
    m.itemId = item.id;
    m.senderId = me.id;
    m.recipientId = recipientId;
    m.subject = Optional.ofNullable(body.get("subject")).orElse("Chat: " + item.title);
    m.body = text.length() > 1500 ? text.substring(0, 1500) : text;
    messages.save(m);

    return ResponseEntity.status(201).body(Map.of("message", Map.of(
        "id", m.id, "itemId", m.itemId, "senderId", m.senderId, "recipientId", m.recipientId,
        "body", m.body, "senderName", me.fullName, "createdAt", m.createdAt.toString()
    )));
  }

  @GetMapping("/items/{id}/chat")
  public ResponseEntity<?> getChat(@RequestHeader(value = "Authorization", required = false) String auth,
                                   @PathVariable String id,
                                   @RequestParam(required = false) String partnerId) {
    Optional<Student> meOpt = resolveUser(auth);
    if (meOpt.isEmpty()) return ResponseEntity.status(401).body(Map.of("error", "Sign in required."));
    Optional<Item> opt = items.findById(id);
    if (opt.isEmpty()) return ResponseEntity.status(404).body(Map.of("error", "Report not found."));
    Item item = opt.get();
    Student me = meOpt.get();
    String partner = (partnerId != null && !partnerId.isBlank()) ? partnerId : item.reporterId;
    Map<String, Student> sMap = studentMap();

    List<Map<String, Object>> out = new ArrayList<>();
    for (Message m : messages.findByItemIdOrderByCreatedAtAsc(id)) {
      boolean inThread = (m.senderId.equals(me.id) && m.recipientId.equals(partner))
          || (m.senderId.equals(partner) && m.recipientId.equals(me.id));
      if (!inThread && !"admin".equals(me.role)) continue;
      if (m.recipientId.equals(me.id) && !m.read) {
        m.read = true;
        messages.save(m);
      }
      Student sender = sMap.get(m.senderId);
      out.add(Map.of(
          "id", m.id, "itemId", m.itemId, "senderId", m.senderId, "recipientId", m.recipientId,
          "body", m.body, "senderName", sender != null ? sender.fullName : "Campus Student",
          "createdAt", m.createdAt.toString()
      ));
    }
    return ResponseEntity.ok(Map.of("messages", out));
  }

  @GetMapping("/chats/threads")
  public ResponseEntity<?> chatThreads(@RequestHeader(value = "Authorization", required = false) String auth) {
    Optional<Student> meOpt = resolveUser(auth);
    if (meOpt.isEmpty()) return ResponseEntity.status(401).body(Map.of("error", "Sign in required."));
    Student me = meOpt.get();
    Map<String, Student> sMap = studentMap();
    Map<String, Item> iMap = new HashMap<>();
    for (Item i : items.findAll()) iMap.put(i.id, i);

    Map<String, Map<String, Object>> threads = new LinkedHashMap<>();
    for (Message m : messages.findAllByOrderByCreatedAtAsc()) {
      boolean visible = "admin".equals(me.role) || m.senderId.equals(me.id) || m.recipientId.equals(me.id);
      if (!visible) continue;
      Item item = iMap.get(m.itemId);
      if (item == null) continue;
      String partnerId = m.senderId.equals(me.id) ? m.recipientId : m.senderId;
      String key = item.id + "::" + partnerId;
      Student partner = sMap.get(partnerId);
      Map<String, Object> t = new LinkedHashMap<>();
      t.put("threadKey", key);
      t.put("itemId", item.id);
      t.put("itemTitle", item.title);
      t.put("partnerId", partnerId);
      t.put("partnerName", partner != null ? partner.fullName : "Campus Student");
      t.put("lastMessage", m.body);
      t.put("lastTimestamp", m.createdAt.toString());
      threads.put(key, t);
    }
    return ResponseEntity.ok(Map.of("threads", threads.values()));
  }

  // ---------- Admin ----------
  @PatchMapping("/admin/items/{id}/status")
  public ResponseEntity<?> updateStatus(@RequestHeader(value = "Authorization", required = false) String auth,
                                        @PathVariable String id,
                                        @RequestBody Map<String, String> body) {
    Optional<Student> meOpt = resolveUser(auth);
    if (meOpt.isEmpty() || !"admin".equals(meOpt.get().role)) {
      return ResponseEntity.status(403).body(Map.of("error", "Admin access required."));
    }
    String status = Optional.ofNullable(body.get("status")).orElse("");
    if (!STATUSES.contains(status)) return ResponseEntity.badRequest().body(Map.of("error", "Invalid status."));
    Optional<Item> opt = items.findById(id);
    if (opt.isEmpty()) return ResponseEntity.notFound().build();
    Item item = opt.get();
    item.status = status;
    item.updatedAt = Instant.now();
    items.save(item);
    return ResponseEntity.ok(Map.of("ok", true));
  }
}
