"use strict";

const securityTests = {
  xssTests: [
    {
      name: "Basic Script Injection",
      method: "POST",
      url: "/api/v1/projects",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer <token>",
      },
      body: {
        title: 'Normal Title<script>alert("XSS")</script>',
        slug: "test-project",
        description: "Safe description",
      },
      expected: "Script tags should be removed",
    },
    {
      name: "Event Handler Injection",
      method: "POST",
      url: "/api/v1/users",
      body: {
        firstname: "John",
        lastname: "Doe<img src=x onerror=alert(1)>",
        email: "test@example.com",
        password: "Test123!",
      },
      expected: "onerror attribute should be removed",
    },
  ],

  nosqlTests: [
    {
      name: "Where Operator Injection",
      method: "GET",
      url: "/api/v1/projects",
      query: {
        filter: JSON.stringify({ $where: "this.private == false" }),
      },
      expected: "Should return 400 Bad Request",
    },
    {
      name: "Regex Operator Abuse",
      method: "GET",
      url: "/api/v1/users",
      query: {
        filter: JSON.stringify({
          email: { $regex: ".*" },
          password: { $ne: null },
        }),
      },
      expected: "Dollar operators should be sanitized",
    },
  ],

  urlTests: [
    {
      name: "Directory Traversal",
      method: "GET",
      url: "/api/v1/projects/../../../etc/passwd",
      expected: "Should return 400 Bad Request",
    },
    {
      name: "JavaScript URL",
      method: "GET",
      url: "/api/v1/projects",
      query: {
        redirect: "javascript:alert(document.cookie)",
      },
      expected: "Should block javascript URLs",
    },
  ],

  fileTests: [
    {
      name: "EXE File Upload",
      method: "POST",
      url: "/api/v1/projects",
      headers: {
        "Content-Type": "multipart/form-data",
        Authorization: "Bearer <token>",
      },
      formData: {
        title: "Test Project",
        slug: "test-project",
        thumbnail: "fake.exe",
      },
      expected: "Should reject executable files",
    },
    {
      name: "Oversized File Upload",
      method: "POST",
      url: "/api/v1/projects",
      headers: {
        "Content-Type": "multipart/form-data",
        Authorization: "Bearer <token>",
      },
      formData: {
        title: "Test Project",
        slug: "test-project",
        thumbnail: "large-file.jpg",
      },
      expected: "Should reject files larger than 10MB",
    },
  ],
};

// Export for use in other test files
module.exports = securityTests;

// Only log if run directly
if (require.main === module) {
  console.log("SECURITY TEST SCENARIOS");
  console.log("------------------------\n");

  Object.entries(securityTests).forEach(([category, tests]) => {
    console.log(`\n${category.toUpperCase()}:`);
    tests.forEach((test, index) => {
      console.log(`\n${index + 1}. ${test.name}`);
      console.log(`   Method: ${test.method}`);
      console.log(`   URL: ${test.url}`);
      console.log(`   Expected: ${test.expected}`);

      if (test.query) {
        console.log(`   Query: ${JSON.stringify(test.query)}`);
      }

      if (test.body) {
        console.log(
          `   Body: ${JSON.stringify(test.body).substring(0, 100)}...`
        );
      }
    });
  });
}
