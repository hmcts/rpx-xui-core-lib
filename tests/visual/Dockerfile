FROM node:24.22.2-bookworm@sha256:6b9d4ea31e614e29f364bf75758458731eb1e105b80c99667438dd6b3fe262e0 AS node24
FROM mcr.microsoft.com/playwright:v1.66.1-noble@sha256:6e51ecafc37cbc4a35e851b5610767561f89e7f0de7d2e91032b74a24f854199
# Copy the pinned Linux binary before executing Node; the image default is not our runtime contract.
COPY --from=node24 /usr/local/bin/node /usr/local/bin/node
RUN node -e "\
  if (process.version !== 'v24.22.2' || process.platform !== 'linux' || process.arch !== 'x64') \
    throw new Error('Expected Node 24.22.2 Linux x64'); \
  console.log(JSON.stringify({node:process.version,platform:process.platform,arch:process.arch}));"
WORKDIR /work
RUN chown pwuser:pwuser /work
USER pwuser
